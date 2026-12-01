import '../../styles/sections/facts.css';
import gsap from 'gsap';
import labelFile from '../../../data/dnaLabels.json' with { type: 'json' };
import { GENRES } from '../../lib/predict2027.mjs';
import { D, YEARS, Y, PLAYERS, timeline, dayOfYear, pubs, allPicks, counterPicks, game, color, fmt, h, esc, coverHtml, icon, reducedMotion } from '../core.js';

// ---------- helpers ----------
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const by = (a, f) => { const m = new Map(); for (const x of a) { const k = f(x); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const EPS = 1e-9;
/** Every item sharing the best value: dir -1 = highest, +1 = lowest. Values are compared exactly (unrounded). */
const tops = (a, f, dir = -1) => {
  const v = a.map((x) => ({ x, v: f(x) })).filter((o) => o.v != null && !Number.isNaN(o.v));
  if (!v.length) return [];
  const best = v.reduce((b, o) => (dir < 0 ? Math.max(b, o.v) : Math.min(b, o.v)), dir < 0 ? -Infinity : Infinity);
  // Exact comparison; the tolerance only absorbs float noise from summing (far below any shown digit).
  return v.filter((o) => Math.abs(o.v - best) <= 1e-9 * Math.max(1, Math.abs(best))).map((o) => o.x);
}
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const uniq = (a) => [...new Set(a)];
/** Round once, half away from zero, without float artefacts (1.05 -> 1.1). */
const round = (v, d = 1) => { const k = 10 ** d; return (Math.sign(v) * Math.round(Math.abs(v) * k + EPS)) / k; };
const n1 = (v) => round(v, 1).toFixed(1);
const s1 = (v) => { const r = round(v, 1); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(1); };
const sc = (v) => String(Math.round(v + EPS));
const pl = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const gname = (r) => ((r.game && r.game.n) || r.n || '').trim();
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const open = (y) => !Y(y).finished;
/** Released during its season: scored that season, or has a release date in or before that year.
 *  (The row's rel flag means "released as of today", so it cannot answer this.) */
const relIn = (r) => r.cs != null || !!(r.rd && +r.rd.slice(0, 4) <= r.y);
/** Qualifier for a fact whose season is still being played. */
const ip = (y) => (open(y) ? ` (${y} is still in progress)` : '');
/** Qualifier for an all-seasons record or total that includes a season still being played. */
const ipAll = () => { const o = YEARS.filter(open); return o.length ? ` (${list(o.map(String))} ${o.length === 1 ? 'is' : 'are'} still in progress)` : ''; };
/** ' so far' when a record ranks data from a season still being played. */
const soFar = () => (YEARS.some(open) ? ' so far' : '');
const anyOpen = () => YEARS.some(open);
/** "A", "A and B" with a verb agreeing: each(['A','B'], 'has', 'have'). */
const who = (names) => list(uniq(names));

/** Every fact generator returns {text, gameKey?, player?} or null when the data has nothing to say. */
export function factPool() {
  const FIN = YEARS.filter((y) => Y(y).finished);
  const P = allPicks();
  const STD = P.filter((r) => !r.cp);
  const ACT = STD.filter((r) => r.active);
  const CPS = counterPicks();
  const uniqueGames = (rows) => [...by(rows, (r) => r.g).values()].map((a) => a[0]);

  const F = [];
  const races = () => FIN.map((y) => { const p = pubs(y); return p.length > 1 ? { y, a: p[0], b: p[1], m: p[0].pts - p[1].pts } : null; }).filter(Boolean);

  // 1 closest title race
  F.push(() => {
    const t = tops(races(), (r) => r.m, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The closest title races were ${list(t.map((r) => String(r.y)))}, each won by ${n1(t[0].m)} points.` };
    const c = t[0];
    return { text: `The closest title race was ${c.y}. ${c.a.player} beat ${c.b.player} by ${n1(c.m)} points.`, player: c.a.player };
  });

  // 2 biggest title margin
  F.push(() => {
    const r = races();
    const t = tops(r, (x) => x.m);
    if (!t.length || r.length < 2) return null;
    if (t.length > 1) return { text: `The most one-sided titles were ${list(t.map((x) => String(x.y)))}, each won by ${n1(t[0].m)} points.` };
    const c = t[0];
    return { text: `The most one-sided title was ${c.y}. ${c.a.player} finished ${n1(c.m)} points clear of ${c.b.player}.`, player: c.a.player };
  });

  // 3 counter picks deciding a title (finished seasons only)
  F.push(() => {
    const flips = [], alts = [];
    for (const y of FIN) {
      const alt = Y(y).pubs.map((p) => ({ p, t: p.pts - sum(p.games.filter((r) => r.cp), (r) => r.pts) })).sort((a, b) => b.t - a.t);
      const champ = pubs(y)[0];
      if (!alt.length || !champ) continue;
      if (alt[0].p.player !== champ.player && alt[0].t - (alt.find((x) => x.p.player === champ.player) || { t: 0 }).t > EPS) flips.push({ y, champ, alt: alt[0] });
      else if (alt.length > 1) alts.push({ y, m: alt[0].t - alt[1].t, champ, second: alt[1].p });
    }
    if (flips.length) {
      return { text: `Counter picks decided ${flips.length === 1 ? 'a title' : flips.length + ' titles'}. Without them, ` + list(flips.map((x) => `${x.alt.p.player} would have won ${x.y} instead of ${x.champ.player}`)) + '.', player: flips[0].alt.p.player };
    }
    const t = tops(alts, (x) => x.m, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `Every champion would still have won without counter picks. The closest margins would have been ${n1(t[0].m)} points, in ${list(t.map((x) => String(x.y)))}.` };
    const c = t[0];
    return { text: `Every champion would still have won without counter picks. The closest would have been ${c.y}, with ${c.champ.player} ahead of ${c.second.player} by ${n1(c.m)} points.`, player: c.champ.player };
  });

  // 4 most counter-picked player
  F.push(() => {
    const v = [...by(CPS.filter((c) => c.victim), (c) => c.victim).entries()];
    const t = tops(v, ([, a]) => a.length);
    if (!t.length) return null;
    const n = t[0][1].length;
    const scope = anyOpen() ? ` across ${YEARS.length} seasons${ipAll()}` : ` across ${YEARS.length} seasons`;
    if (t.length > 1) return { text: `${who(t.map(([k]) => k))} have each been counter-picked ${pl(n, 'time')}${scope}, more than anyone else.` };
    const [victim, a] = t[0];
    const pt = tops([...by(a, (c) => c.picker).entries()], ([, x]) => x.length);
    const k = pt[0][1].length;
    return { text: `${victim} is the league's favourite target: counter-picked ${pl(n, 'time')}${scope}. ${who(pt.map(([p]) => p))} did it ${k === 1 ? 'once' : k + ' times'}${pt.length > 1 ? ' each' : ''}, more than anyone else.`, player: victim };
  });

  // 5 highest-scoring game
  F.push(() => {
    const t = tops(ACT.filter((r) => r.pts > 0), (r) => r.pts);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map(gname))} share the record for the highest-scoring game${anyOpen() ? ' so far' : ''}: ${n1(t[0].pts)} points each${ipAll()}.` };
    const r = t[0];
    return { text: `The highest-scoring game in league history${soFar()} is ${gname(r)}. It earned ${n1(r.pts)} points for ${r.player} in ${r.y}, from a critic score of ${sc(r.cs)}${ip(r.y)}.`, gameKey: r.g, player: r.player };
  });

  // 6 worst counter pick
  F.push(() => {
    const t = tops(CPS.filter((c) => c.pts < 0), (c) => c.pts, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The worst counter picks${anyOpen() ? ' so far' : ''} each cost their picker ${n1(-t[0].pts)} points: ${list(t.map((c) => `${c.picker} against ${c.n.trim()} (${c.y})`))}${ipAll()}.` };
    const c = t[0];
    return { text: `The worst counter pick${soFar()}: ${c.picker} bet against ${c.n.trim()} in ${c.y}. It scored ${sc(c.cs)} and cost ${c.picker} ${n1(-c.pts)} points${ip(c.y)}.`, gameKey: c.g, player: c.picker, num: n1(-c.pts) };
  });

  // 7 low hype, big score
  F.push(() => {
    const t = tops(uniqueGames(ACT.filter((r) => r.game && r.game.hype != null && r.cs != null && r.cs > 85)), (r) => r.game.hype, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map(gname))} each had a hype factor of only ${n1(t[0].game.hype)} and still scored above 85.` };
    const r = t[0];
    return { text: `${gname(r)} had a hype factor of only ${n1(r.game.hype)} and still scored ${sc(r.cs)}, the lowest hype of any picked game above 85${soFar()}. ${r.player} had it in ${r.y}${ip(r.y)}.`, gameKey: r.g, player: r.player };
  });

  // 8 high hype, flop
  F.push(() => {
    const t = tops(uniqueGames(ACT.filter((r) => r.game && r.game.hype != null && r.cs != null && r.cs < 70)), (r) => r.game.hype);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map(gname))} each came in with a hype factor of ${n1(t[0].game.hype)} and scored below 70.` };
    const r = t[0];
    return { text: `${gname(r)} came in with a hype factor of ${n1(r.game.hype)}, the highest of any picked game that scored below 70${soFar()}. It scored ${sc(r.cs)} and cost ${r.player} ${n1(-r.pts)} points in ${r.y}${ip(r.y)}.`, gameKey: r.g, player: r.player };
  });

  // 9 first draft position (finished seasons)
  F.push(() => {
    const a = FIN.map((y) => { const p = Y(y).pubs.find((q) => q.draftPos === 1); return p ? { y, p } : null; }).filter(Boolean);
    if (a.length < 2) return null;
    const won = a.filter((x) => x.p.rank === 1).length;
    return { text: `Drafting first has won the title ${won === 0 ? 'no times' : won === 1 ? 'once' : won === 2 ? 'twice' : won + ' times'} in ${a.length} finished seasons. ` + list(a.map((x) => `${x.y}: ${x.p.player} ${fmt.ord(x.p.rank)}`)) + '.' };
  });

  // 10 most budget left in one season (finished seasons)
  F.push(() => {
    const t = tops(FIN.flatMap((y) => Y(y).pubs.map((p) => ({ y, p }))), (x) => x.p.budget);
    if (!t.length || !t[0].p.budget) return null;
    if (t.length > 1) return { text: `The most budget anyone has left unspent in a finished season is $${t[0].p.budget} of $100. ${list(t.map((x) => `${x.p.player} (${x.y})`))} all did it.` };
    const m = t[0];
    return { text: `${m.p.player} finished ${m.y} with $${m.p.budget} of the $100 budget unspent. Nobody has left more money on the table in one season.`, player: m.p.player };
  });

  // 11 total unspent across finished seasons
  F.push(() => {
    const rows = [...by(FIN.flatMap((y) => Y(y).pubs), (p) => p.player).entries()].map(([k, a]) => ({ k, v: sum(a, (p) => p.budget), n: a.length }));
    const t = tops(rows, (x) => x.v);
    if (!t.length || !t[0].v) return null;
    const all = sum(rows, (x) => x.v);
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} have each left $${t[0].v} unspent in finished seasons, the most in the league. All publishers together have left $${all} unspent.` };
    const m = t[0];
    return { text: `In ${m.n} finished ${m.n === 1 ? 'season' : 'seasons'}, ${m.k} has left $${m.v} unspent, the most in the league. All publishers together have left $${all} unspent.`, player: m.k };
  });

  // 12 game picked most often (by total picks; seasons stated without a superlative)
  F.push(() => {
    const g = [...by(P, (r) => (r.game && r.game.id) || gname(r).toLowerCase()).values()].map((a) => ({ a, s: new Set(a.map((r) => r.y)).size }));
    const t = tops(g, (x) => x.a.length);
    if (!t.length || t[0].a.length < 2) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => gname(x.a[x.a.length - 1])))} have each been picked ${t[0].a.length} times, more than any other game.` };
    const m = t[0], last = m.a[m.a.length - 1];
    return { text: `${gname(last)} has been picked ${m.a.length} times, more than any other game${soFar()}. It has been on a roster in ${m.s} different seasons.`, gameKey: last.g };
  });

  // 13 release month (denominator = every picked game that got a critic score)
  F.push(() => {
    const scored = uniqueGames(ACT.filter((r) => r.cs != null));
    const dated = scored.filter((r) => r.rd && +r.rd.slice(0, 4) === r.y);
    if (dated.length < 12) return null;
    const months = [...by(dated, (r) => +r.rd.slice(5, 7) - 1).entries()];
    const t = tops(months, ([, a]) => a.length);
    const n = t[0][1].length;
    const pct = Math.round((n / scored.length) * 100);
    if (t.length > 1) return { text: `${list(t.map(([m]) => MONTH_LONG[m]))} are the league's busiest months. ${n} of the ${scored.length} picked games that scored came out in each, ${pct}%.` };
    const mi = t[0][0];
    return { text: `${MONTH_LONG[mi]} is the league's busiest month. ${n} of the ${scored.length} picked games that scored came out in ${MONTH_LONG[mi]}, ${pct}%${ipAll()}.` };
  });

  // 14 publisher name history
  F.push(() => {
    const rows = [...by(YEARS.flatMap((y) => Y(y).pubs), (p) => p.player).entries()].map(([k, a]) => ({ k, names: uniq(a.map((p) => p.name)) }));
    const t = tops(rows, (x) => x.names.length);
    if (!t.length || t[0].names.length < 2) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} have each run ${t[0].names.length} different publishers, more than anyone else.` };
    const m = t[0];
    return { text: `${m.k} has run ${m.names.length} different publishers: ${list(m.names)}.`, player: m.k };
  });

  // 15 best $1 bid
  F.push(() => {
    const t = tops(ACT.filter((r) => r.bid === 1 && r.pts > 0), (r) => r.pts);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The best $1 bids${anyOpen() ? ' so far' : ''} each returned ${n1(t[0].pts)} points: ${list(t.map((r) => `${r.player} for ${gname(r)} (${r.y})`))}.` };
    const r = t[0];
    return { text: `The best $1 ever spent${soFar()}: ${r.player} bid the minimum on ${gname(r)} in ${r.y} and it returned ${n1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: r.player };
  });

  // 16 biggest bid, with ties, then the best-returning of those bids
  F.push(() => {
    const t = tops(STD.filter((r) => r.bid != null), (r) => r.bid);
    if (!t.length) return null;
    const amt = t[0].bid;
    const outcome = (r) => (!r.active ? `${r.player} later dropped it.`
      : r.cs != null ? `It scored ${sc(r.cs)}, worth ${s1(r.pts)} points${ip(r.y)}.`
        : open(r.y) ? `It has not scored yet${ip(r.y)}.` : 'It never got a critic score that season.');
    if (t.length === 1) {
      const r = t[0];
      return { text: `The biggest winning bid in league history${soFar()} is $${amt}, by ${r.player} for ${gname(r)} in ${r.y}. ${outcome(r)}`, gameKey: r.g, player: r.player };
    }
    const best = tops(t.filter((r) => r.active && r.cs != null), (r) => r.pts);
    const lead = `The biggest winning bid in league history${soFar()} is $${amt}, made ${t.length} times.`;
    if (best.length !== 1) return { text: `${lead} ${list(t.map((r) => `${r.player} for ${gname(r)} (${r.y})`))}.` };
    const r = best[0];
    return { text: `${lead} The best return came from ${r.player}'s bid on ${gname(r)} in ${r.y}: ${s1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: r.player };
  });

  // 17 highest average critic score (Fantasy Critic all-time stats: finished seasons)
  F.push(() => {
    const a = D.allTime.filter((p) => p.averageCriticScore != null);
    const t = tops(a, (p) => p.averageCriticScore);
    if (a.length < 2 || !t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((p) => p.playerName))} share the best average critic score: ${n1(t[0].averageCriticScore)}.` };
    const next = tops(a.filter((p) => p !== t[0]), (p) => p.averageCriticScore);
    return { text: `${t[0].playerName} picks the best-reviewed games. Their average critic score is ${n1(t[0].averageCriticScore)}, ahead of ${who(next.map((p) => p.playerName))} on ${n1(next[0].averageCriticScore)}.`, player: t[0].playerName };
  });

  // 18 biggest single-season total
  F.push(() => {
    const t = tops(YEARS.flatMap((y) => Y(y).pubs.map((p) => ({ y, p }))), (x) => x.p.pts);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The biggest season total is ${n1(t[0].p.pts)} points, shared by ${list(t.map((x) => `${x.p.player} (${x.y})`))}.` };
    const m = t[0];
    return { text: `The biggest season total${soFar()} belongs to ${m.p.player}: ${n1(m.p.pts)} points in ${m.y}, as ${m.p.name}${ip(m.y)}.`, player: m.p.player };
  });

  // 19/20 rank jump and rank fall between consecutive finished seasons
  const moves = [];
  for (let i = 1; i < FIN.length; i++) {
    const a = FIN[i - 1], b = FIN[i];
    for (const p of Y(b).pubs) { const q = Y(a).pubs.find((x) => x.player === p.player); if (q) moves.push({ player: p.player, a, b, ra: q.rank, rb: p.rank, d: q.rank - p.rank }); }
  }
  const moveText = (m) => `${m.player} (${fmt.ord(m.ra)} in ${m.a}, ${fmt.ord(m.rb)} in ${m.b})`;
  F.push(() => {
    const t = tops(moves, (x) => x.d);
    if (!t.length || t[0].d <= 0) return null;
    if (t.length > 1) return { text: `The biggest climb from one season to the next is ${t[0].d} places, shared by ${list(t.map(moveText))}.` };
    const m = t[0];
    return { text: `The biggest climb from one season to the next: ${m.player} went from ${fmt.ord(m.ra)} in ${m.a} to ${fmt.ord(m.rb)} in ${m.b}.`, player: m.player };
  });
  F.push(() => {
    const t = tops(moves, (x) => x.d, 1);
    if (!t.length || t[0].d >= 0) return null;
    if (t.length > 1) return { text: `The hardest fall from one season to the next is ${-t[0].d} places, shared by ${list(t.map(moveText))}.` };
    const m = t[0];
    return { text: `The hardest fall: ${m.player} finished ${fmt.ord(m.ra)} in ${m.a} and ${fmt.ord(m.rb)} in ${m.b}.`, player: m.player };
  });

  // 21/22 draft versus bids per player (all seasons, current included)
  const split = [...by(ACT, (r) => r.player).entries()].map(([k, a]) => ({ k, d: sum(a.filter((r) => r.how === 'draft'), (r) => r.pts), b: sum(a.filter((r) => r.how === 'bid'), (r) => r.pts) }));
  F.push(() => {
    const t = tops(split, (x) => x.d - x.b);
    if (!t.length || t[0].d - t[0].b <= 0) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} lean hardest on draft day, each with ${n1(t[0].d - t[0].b)} more points from drafted games than from bids${ipAll()}.` };
    const m = t[0];
    return { text: `${m.k} wins on draft day. Their drafted games have earned ${n1(m.d)} points, their bids ${n1(m.b)}${ipAll()}.`, player: m.k };
  });
  F.push(() => {
    const t = tops(split, (x) => x.b - x.d);
    if (!t.length || t[0].b - t[0].d <= 0) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} do their best work after the draft, each with ${n1(t[0].b - t[0].d)} more points from bids than from the draft${ipAll()}.` };
    const m = t[0];
    return { text: `${m.k} does their best work after the draft. Their bids have earned ${n1(m.b)} points, their drafted games ${n1(m.d)}${ipAll()}.`, player: m.k };
  });

  // 23 best-scoring game the league dropped
  F.push(() => {
    const t = tops(STD.filter((r) => !r.active && r.game && r.game.cs != null), (r) => r.game.cs);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The best-scoring games the league dropped each went on to score ${sc(t[0].game.cs)}: ${list(t.map((r) => `${gname(r)} (${r.player}, ${r.y})`))}.` };
    const r = t[0];
    return { text: `${r.player} dropped ${gname(r)} in ${r.y}. It went on to score ${sc(r.game.cs)}, the best score of any game the league let go${soFar()}.`, gameKey: r.g, player: r.player };
  });

  // 24 games held at the end of a finished season that never released that year
  F.push(() => {
    const a = ACT.filter((r) => Y(r.y).finished && !relIn(r));
    if (!a.length) return null;
    const t = tops([...by(a, (r) => r.player).entries()], ([, x]) => x.length);
    const n = t[0][1].length;
    return { text: `${a.length} games sat on rosters at the end of a finished season without ever releasing that year. ${t.length > 1 ? `${who(t.map(([k]) => k))} held the most, ${n} each.` : `${t[0][0]} held the most: ${n}.`}`, player: t.length === 1 ? t[0][0] : undefined };
  });

  // 25 longest publisher name
  F.push(() => {
    const all = YEARS.flatMap((y) => Y(y).pubs.map((p) => ({ y, p })));
    const t = tops(uniq(all.map((x) => x.p.name)).map((name) => all.find((x) => x.p.name === name)), (x) => x.p.name.length);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The longest publisher names are ${t[0].p.name.length} characters: ${list(t.map((x) => `"${x.p.name}"`))}.` };
    const m = t[0];
    return { text: `The longest publisher name in league history is "${m.p.name}", ${m.p.name.length} characters, run by ${m.p.player} in ${m.y}.`, player: m.p.player };
  });

  // 26 counter picks that paid off
  F.push(() => {
    const done = CPS.filter((c) => c.active && c.cs != null);
    if (!done.length) return null;
    const pos = done.filter((c) => c.pts > 0);
    if (!pos.length) return { text: `Of ${done.length} counter picks that got a critic score, none has paid off for the picker${ipAll()}.` };
    const t = tops(pos, (c) => c.pts);
    const head = `Of ${done.length} counter picks that got a critic score, ${pos.length} paid off for the picker${ipAll()}.`;
    if (t.length > 1) return { text: `${head} The best each returned ${s1(t[0].pts)} points: ${list(t.map((c) => `${c.picker} against ${c.n.trim()} (${c.y})`))}.` };
    const b = t[0];
    return { text: `${head} The best${soFar()} was ${b.picker} against ${b.n.trim()} in ${b.y}: ${s1(b.pts)} points.`, gameKey: b.g, player: b.picker };
  });

  // 27 average critic score
  F.push(() => {
    const a = uniqueGames(ACT.filter((r) => r.cs != null));
    if (!a.length) return null;
    const avg = sum(a, (r) => r.cs) / a.length;
    const above = a.filter((r) => r.cs > 70).length;
    return { text: `The ${a.length} picked games that got a critic score average ${n1(avg)}, ${s1(avg - 70)} against the 70 baseline. ${above} of them scored above 70${ipAll()}.` };
  });

  // 28 bidding wars
  F.push(() => {
    const wins = new Map();
    let wars = 0;
    for (const y of YEARS) for (const s of Y(y).sets) {
      for (const bids of by(s.bids.filter((b) => !b.cp && b.g), (b) => b.g).values()) {
        if (new Set(bids.map((b) => b.pl)).size < 2) continue;
        const w = bids.find((b) => b.ok);
        if (!w || !w.pl) continue;
        wars++;
        wins.set(w.pl, (wins.get(w.pl) || 0) + 1);
      }
    }
    const t = tops([...wins.entries()], (x) => x[1]);
    if (!t.length || wars < 2) return null;
    const head = `${wars} times two or more publishers bid on the same game in the same week${ipAll()}.`;
    if (t.length > 1) return { text: `${head} ${who(t.map(([k]) => k))} won the most of those bidding wars, ${t[0][1]} each.` };
    return { text: `${head} ${t[0][0]} won ${t[0][1]} of those bidding wars, more than anyone.`, player: t[0][0] };
  });

  // 29 draft versus bid share of league points
  F.push(() => {
    const d = sum(ACT.filter((r) => r.how === 'draft'), (r) => r.pts), b = sum(ACT.filter((r) => r.how === 'bid'), (r) => r.pts);
    if (d + b <= 0) return null;
    return { text: `${Math.round((d / (d + b)) * 100)}% of the league's points from standard games came from the draft and ${Math.round((b / (d + b)) * 100)}% from bids. That is ${n1(d)} points against ${n1(b)}${ipAll()}.` };
  });

  // 30 most failed bids
  F.push(() => {
    const f = YEARS.flatMap((y) => Y(y).sets.flatMap((s) => s.bids.filter((b) => !b.ok && b.pl)));
    if (!f.length) return null;
    const t = tops([...by(f, (b) => b.pl).entries()], ([, a]) => a.length);
    const n = t[0][1].length;
    return { text: `${f.length} bids have failed in league history${ipAll()}. ${t.length > 1 ? `${who(t.map(([k]) => k))} lost the most, ${n} each.` : `${t[0][0]} lost the most: ${n}.`}`, player: t.length === 1 ? t[0][0] : undefined };
  });

  // 31 most drops
  F.push(() => {
    const f = STD.filter((r) => !r.active);
    if (!f.length) return null;
    const t = tops([...by(f, (r) => r.player).entries()], ([, a]) => a.length);
    const n = t[0][1].length;
    if (t.length > 1) return { text: `${who(t.map(([k]) => k))} have each dropped ${pl(n, 'game')}, more than anyone else. The league has dropped ${f.length} in all${ipAll()}.` };
    return { text: `${t[0][0]} has dropped ${pl(n, 'game')}, more than anyone. The league has dropped ${f.length} in all${ipAll()}.`, player: t[0][0] };
  });

  // 32 lowest winning total (finished seasons)
  F.push(() => {
    const a = FIN.map((y) => ({ y, p: pubs(y)[0] })).filter((x) => x.p);
    if (a.length < 2) return null;
    const t = tops(a, (x) => x.p.pts, 1);
    if (t.length > 1) return { text: `The lowest total to win a title is ${n1(t[0].p.pts)} points, by ${list(t.map((x) => `${x.p.player} (${x.y})`))}.` };
    const m = t[0];
    return { text: `The lowest total to win a title was ${n1(m.p.pts)} points, by ${m.p.player} in ${m.y}.`, player: m.p.player };
  });

  // 33 first overall picks (standard picks, finished seasons)
  F.push(() => {
    const a = STD.filter((r) => r.pick === 1 && Y(r.y).finished);
    if (a.length < 2) return null;
    const avg = `First overall picks have averaged ${n1(sum(a, (r) => r.pts) / a.length)} points in ${a.length} finished seasons.`;
    const t = tops(a, (r) => r.pts || 0);
    if (t.length > 1) return { text: `${avg} The best returned ${s1(t[0].pts)} each: ${list(t.map((r) => `${gname(r)} (${r.player}, ${r.y})`))}.` };
    const b = t[0];
    return { text: `${avg} The best was ${gname(b)} for ${b.player} in ${b.y}: ${s1(b.pts)}.`, gameKey: b.g, player: b.player };
  });

  // 34 busiest bidding night (date from the run's name, e.g. "Drop/Bid Processing (Saturday, 22 June 2024)")
  F.push(() => {
    const all = YEARS.flatMap((y) => Y(y).sets.map((s) => ({ y, s })));
    const t = tops(all, (x) => x.s.bids.length);
    if (!t.length || t[0].s.bids.length < 2) return null;
    const when = (x) => {
      const m = /\((\w+),\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\)/.exec(x.s.name || '');
      return m ? `${m[1]} ${+m[2]} ${m[3]} ${m[4]}` : fmt.date(x.s.t);
    };
    const n = t[0].s.bids.length;
    if (t.length > 1) return { text: `The busiest bidding nights had ${n} bids each: ${list(t.map(when))}.` };
    const x = t[0];
    return { text: `The busiest bidding night was ${when(x)}: ${n} bids from ${new Set(x.s.bids.map((b) => b.pl)).size} publishers in one processing run, the most${soFar()}${ip(x.y)}.`, num: `${n} bids` };
  });

  // 35 most titles (finished seasons)
  F.push(() => {
    const a = D.allTime.filter((p) => p.yearsWon && p.yearsWon.length);
    const t = tops(a, (p) => p.yearsWon.length);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((p) => p.playerName))} have each won ${pl(t[0].yearsWon.length, 'title')}, the most in the league.` };
    const p = t[0];
    return { text: `${p.playerName} has won ${pl(p.yearsWon.length, 'title')}: ${list(p.yearsWon.map(String))}. Nobody has won more.`, player: p.playerName };
  });


  // ===================== more generators =====================
  // Generators below may return an array: one variant per player, pair or season. Each array counts as one fact
  // in the pool, and a different variant can come up each time it is drawn.
  const PL = PLAYERS.filter((p) => P.some((r) => r.player === p));
  const seasonsOf = (p) => YEARS.filter((y) => Y(y).pubs.some((q) => q.player === p));
  const finOf = (p) => FIN.filter((y) => Y(y).pubs.some((q) => q.player === p));
  const pubAt = (y, p) => Y(y).pubs.find((q) => q.player === p);
  const nSeasonPlayers = (y) => Y(y).pubs.length;
  // Round = the publisher's own order of standard draft picks (dropped picks included), not the overall pick number,
  // because counter picks share the pick numbering in some seasons.
  const ownRound = new Map();
  for (const y of YEARS) for (const q of Y(y).pubs) {
    STD.filter((r) => r.y === y && r.player === q.player && r.pick).sort((a, b) => a.pick - b.pick).forEach((r, i) => ownRound.set(r, i + 1));
  }
  const round_ = (r) => ownRound.get(r) ?? null;
  const ipRows = (rows) => (rows.some((r) => open(r.y)) ? ipAll() : '');
  const ipYears = (ys) => (ys.some(open) ? ipAll() : '');
  const allBids = YEARS.flatMap((y) => Y(y).sets.flatMap((s) => s.bids.filter((b) => b.pl).map((b) => ({ ...b, y, s }))));
  const setDate = (s) => {
    const m = /\(\w+,\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\)/.exec(s.name || '');
    if (m) { const mi = MONTH_LONG.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()); if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`; }
    return (s.t || '').slice(0, 10) || null;
  };
  const dm = (iso) => { const [, m, d] = iso.split('-'); return `${+d} ${MONTH_LONG[+m - 1]}`; };
  const scoredRows = (rows) => rows.filter((r) => r.active && r.cs != null);
  const avg = (a, f) => (a.length ? sum(a, f) / a.length : null);

  // P1 each player's best game
  F.push(() => PL.map((p) => {
    const t = tops(ACT.filter((r) => r.player === p && r.pts > 0), (r) => r.pts);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `${p}'s best game ever${soFar()} is ${gname(r)}: ${s1(r.pts)} points in ${r.y}${ip(r.y)}.`, gameKey: r.g, player: p, num: s1(r.pts) };
  }).filter(Boolean));

  // P2 each player's worst game
  F.push(() => PL.map((p) => {
    const t = tops(ACT.filter((r) => r.player === p && r.cs != null && r.pts < 0), (r) => r.pts, 1);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `${p}'s worst pick${soFar()} was ${gname(r)} in ${r.y}. It scored ${sc(r.cs)} and cost ${n1(-r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: p, num: n1(-r.pts) };
  }).filter(Boolean));

  // P3 each player's best and worst finished season
  F.push(() => PL.map((p) => {
    const ys = finOf(p);
    if (ys.length < 3) return null;
    const rows = ys.map((y) => ({ y, q: pubAt(y, p) }));
    const best = tops(rows, (x) => x.q.pts), worst = tops(rows, (x) => x.q.pts, 1);
    if (best.length !== 1 || worst.length !== 1) return null;
    return { text: `${p}'s highest-scoring finished season was ${best[0].y}: ${n1(best[0].q.pts)} points, finishing ${fmt.ord(best[0].q.rank)}. The lowest-scoring finished season was ${worst[0].y}: ${n1(worst[0].q.pts)} points, finishing ${fmt.ord(worst[0].q.rank)}.`, player: p, num: n1(best[0].q.pts) };
  }).filter(Boolean));

  // P4 each player's favourite release month
  F.push(() => PL.map((p) => {
    const rows = uniqueGames(ACT.filter((r) => r.player === p && r.cs != null && r.rd && +r.rd.slice(0, 4) === r.y));
    if (rows.length < 10) return null;
    const t = tops([...by(rows, (r) => +r.rd.slice(5, 7) - 1).entries()], ([, a]) => a.length);
    if (t.length !== 1 || t[0][1].length < 4) return null;
    return { text: `More of ${p}'s scored picks came out in ${MONTH_LONG[t[0][0]]} than in any other month: ${t[0][1].length} of the ${rows.length} with a release date in their season${ipRows(rows)}.`, player: p, num: String(t[0][1].length) };
  }).filter(Boolean));

  // P5 each player's repeat franchise word in their game names
  F.push(() => {
    const STOP = new Set(['the', 'of', 'and', 'for', 'game', 'games', 'edition', 'remake', 'part', 'chronicles', 'legend', 'world', 'tales', 'from', 'with', 'into', 'about', 'rise', 'last', 'new', 'remastered', 'director', 'directors', 'deluxe', 'definitive', 'complete']);
    return PL.map((p) => {
      const gs = uniq(P.filter((r) => r.player === p).map((r) => (r.game && r.game.id) || gname(r)));
      const nameOf = new Map(P.filter((r) => r.player === p).map((r) => [(r.game && r.game.id) || gname(r), gname(r)]));
      const words = new Map();
      for (const id of gs) for (const w of uniq((nameOf.get(id) || '').toLowerCase().match(/[a-z][a-z']{3,}/g) || [])) { if (STOP.has(w)) continue; if (!words.has(w)) words.set(w, []); words.get(w).push(nameOf.get(id)); }
      const t = tops([...words.entries()], ([, a]) => a.length);
      if (t.length !== 1 || t[0][1].length < 3) return null;
      const [w, names] = t[0];
      return { text: `${p} keeps coming back to one word: ${names.length} different games with "${w.charAt(0).toUpperCase() + w.slice(1)}" in the name, including ${list(names.slice(0, 3))}.`, player: p, num: String(names.length), ys: P.filter((r) => r.player === p && names.includes(gname(r))).map((r) => r.y) };
    }).filter(Boolean);
  });

  // P6 each player's average winning bid
  F.push(() => {
    const won = allBids.filter((b) => b.ok);
    const lg = avg(won, (b) => b.amt);
    return PL.map((p) => {
      const a = won.filter((b) => b.pl === p);
      if (a.length < 5) return null;
      const v = avg(a, (b) => b.amt);
      const tot = allBids.filter((b) => b.pl === p).length;
      return { text: `${p} has won ${a.length} of ${tot} bids, counter-pick bids included, and paid $${n1(v)} on average for the ones won. The league average is $${n1(lg)}${ipYears(uniq(a.map((b) => b.y)))}.`, player: p, num: '$' + n1(v) };
    }).filter(Boolean);
  });

  // P7 each player's biggest bid and what it returned
  F.push(() => PL.map((p) => {
    const t = tops(STD.filter((r) => r.player === p && r.bid != null), (r) => r.bid);
    if (t.length !== 1 || t[0].bid < 10) return null;
    const r = t[0];
    const out = !r.active ? 'and later dropped it' : r.cs != null ? `and it returned ${s1(r.pts)} points` : open(r.y) ? 'and it has not scored yet' : 'and it never got a critic score that season';
    return { text: `${p}'s biggest winning bid is $${r.bid}, on ${gname(r)} in ${r.y}, ${out}${ip(r.y)}.`, gameKey: r.g, player: p, num: '$' + r.bid };
  }).filter(Boolean));

  // P8 each player's share of points from bids
  F.push(() => split.map((x) => {
    if (x.d + x.b <= 0) return null;
    const pct = Math.round((x.b / (x.d + x.b)) * 100);
    return { text: `${pct}% of ${x.k}'s points from standard games came from bids, the rest from the draft${ipAll()}.`, player: x.k, num: pct + '%' };
  }).filter(Boolean));

  // P9 each player's 90+ games
  F.push(() => PL.map((p) => {
    const a = uniqueGames(ACT.filter((r) => r.player === p && r.cs != null && r.cs >= 90));
    const n = seasonsOf(p).length;
    if (!a.length) return { text: `${p} has never had a picked game score 90 or more, in ${n} seasons${ipYears(seasonsOf(p))}.`, player: p, num: String(n) };
    const shown = a.slice(0, 3).map((r) => `${gname(r)} (${sc(r.cs)})`);
    return { text: `${p} has had ${pl(a.length, 'game')} score 90 or more${ipYears(seasonsOf(p))}: ${a.length > 3 ? shown.join(', ') + ` and ${a.length - 3} more` : list(shown)}.`, player: p, num: String(a.length) };
  }).filter(Boolean));

  // P10 each player's sub-70 games
  F.push(() => PL.map((p) => {
    const sc_ = uniqueGames(ACT.filter((r) => r.player === p && r.cs != null));
    const a = sc_.filter((r) => r.cs < 70);
    if (sc_.length < 10) return null;
    return { text: `${a.length} of ${p}'s ${sc_.length} scored games came in below 70 and lost them points${ipRows(sc_)}.`, player: p, num: String(a.length) };
  }).filter(Boolean));

  // P11 each player's counter picks that paid off
  F.push(() => PL.map((p) => {
    const a = CPS.filter((c) => c.picker === p && c.active && c.cs != null);
    if (a.length < 3) return null;
    const pos = a.filter((c) => c.pts > 0);
    return { text: `${pos.length} of ${p}'s ${a.length} scored counter picks paid off. Net, counter picks have ${sum(a, (c) => c.pts) < 0 ? 'cost' : 'earned'} ${p} ${n1(Math.abs(sum(a, (c) => c.pts)))} points${ipRows(a)}.`, player: p, num: n1(Math.abs(sum(a, (c) => c.pts))) };
  }).filter(Boolean));

  // P12 each player as a target: how often, and what it cost the attackers
  F.push(() => PL.map((p) => {
    const a = CPS.filter((c) => c.victim === p);
    if (a.length < 3) return null;
    const tot = sum(a.filter((c) => c.active), (c) => c.pts);
    return { text: `${p} has been counter-picked ${a.length} times. Those counter picks ${tot < 0 ? 'cost the pickers' : 'earned the pickers'} ${n1(Math.abs(tot))} points in total${ipRows(a)}.`, player: p, num: n1(Math.abs(tot)) };
  }).filter(Boolean));

  // P13 nemesis and favourite victim
  F.push(() => PL.map((p) => {
    const them = tops([...by(CPS.filter((c) => c.victim === p), (c) => c.picker).entries()], ([, a]) => a.length);
    const mine = tops([...by(CPS.filter((c) => c.picker === p && c.victim), (c) => c.victim).entries()], ([, a]) => a.length);
    if (them.length !== 1 || mine.length !== 1 || them[0][1].length < 2 || mine[0][1].length < 2) return null;
    return { text: `${p}'s nemesis is ${them[0][0]}, who has counter-picked them ${them[0][1].length} times. ${p}'s favourite target is ${mine[0][0]}: ${mine[0][1].length} counter picks${ipAll()}.`, player: p, num: String(them[0][1].length) };
  }).filter(Boolean));

  // P14 average draft slot against average finish
  F.push(() => PL.map((p) => {
    const ys = finOf(p).filter((y) => pubAt(y, p).draftPos);
    if (ys.length < 3) return null;
    const d = avg(ys, (y) => pubAt(y, p).draftPos), f = avg(ys, (y) => pubAt(y, p).rank);
    return { text: `In ${ys.length} finished seasons, ${p} has drafted from slot ${n1(d)} on average and finished ${n1(f)} on average.`, player: p, num: n1(f) };
  }).filter(Boolean));

  // P15 games dropped, and the best one that got away
  F.push(() => PL.map((p) => {
    const a = STD.filter((r) => r.player === p && !r.active);
    if (a.length < 3) return null;
    const t = tops(a.filter((r) => r.game && r.game.cs != null), (r) => r.game.cs);
    const tail = t.length === 1 ? ` The best of them, ${gname(t[0])}, went on to score ${sc(t[0].game.cs)}.` : ' None of them has gone on to get a critic score.';
    return { text: `${p} has dropped ${a.length} games${a.some((r) => open(r.y)) ? ' so far' : ''}.${tail}`, player: p, gameKey: t.length === 1 ? t[0].g : undefined, num: String(a.length), ys: a.map((r) => r.y) };
  }).filter(Boolean));

  // P16 unspent budget by season
  F.push(() => PL.map((p) => {
    const ys = finOf(p);
    if (ys.length < 3) return null;
    const left = ys.map((y) => pubAt(y, p).budget);
    return { text: `Money ${p} left unspent at the end of each finished season: ${list(ys.map((y, i) => `$${left[i]} in ${y}`))}.`, player: p };
  }).filter(Boolean));

  // P17 each player's publisher names
  F.push(() => PL.map((p) => {
    const rows = seasonsOf(p).map((y) => ({ y, n: pubAt(y, p).name }));
    if (uniq(rows.map((x) => x.n)).length < 3) return null;
    return { text: `${p}'s publishers, season by season: ${list(rows.map((x) => `${x.n} (${x.y})`))}.`, player: p, num: false };
  }).filter(Boolean));

  // ---- head to head (finished seasons) ----
  const pairs = [];
  for (let i = 0; i < PL.length; i++) for (let j = i + 1; j < PL.length; j++) {
    const a = PL[i], b = PL[j];
    const ys = FIN.filter((y) => pubAt(y, a) && pubAt(y, b));
    if (ys.length < 3) continue;
    const wa = ys.filter((y) => pubAt(y, a).rank < pubAt(y, b).rank).length;
    pairs.push({ a, b, n: ys.length, wa, wb: ys.length - wa });
  }
  // H1 one variant per pair
  F.push(() => pairs.map((x) => {
    const [hi, lo, w] = x.wa >= x.wb ? [x.a, x.b, x.wa] : [x.b, x.a, x.wb];
    if (x.wa === x.wb) return { text: `${x.a} and ${x.b} are dead level: each has finished above the other ${x.wa} times in ${x.n} finished seasons together.`, player: x.a, num: `${x.wa} times` };
    return { text: `${hi} has finished above ${lo} in ${w} of their ${x.n} finished seasons together.`, player: hi, num: String(w) };
  }));
  // H2 most lopsided pairing
  F.push(() => {
    const t = tops(pairs, (x) => Math.abs(x.wa - x.wb) / x.n);
    if (t.length !== 1) return null;
    const x = t[0];
    const [hi, lo, w] = x.wa >= x.wb ? [x.a, x.b, x.wa] : [x.b, x.a, x.wb];
    return { text: `The most one-sided rivalry: ${hi} has finished above ${lo} in ${w} of ${x.n} finished seasons.`, player: hi, num: `${w} of ${x.n}` };
  });
  // H3 most even pairing
  F.push(() => {
    const ev = pairs.filter((x) => x.wa === x.wb);
    const t = tops(ev, (x) => x.n);
    if (!t.length || t.length > 2) return null;
    return { text: `The most even rivalry: ${list(t.map((x) => `${x.a} and ${x.b}`))} have each finished ahead ${t[0].wa} times in ${t[0].n} finished seasons together.`, num: String(t[0].wa) };
  });

  // ---- draft ----
  const DRAFT = STD.filter((r) => r.pick);
  // D1 best pick from the last round of a draft
  F.push(() => {
    const last = DRAFT.filter((r) => round_(r) === Math.max(...DRAFT.filter((q) => q.y === r.y).map(round_)));
    const t = tops(last.filter((r) => r.active && r.pts > 0), (r) => r.pts);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The best last-round pick${soFar()}: ${r.player} took ${gname(r)} at pick ${r.pick} in ${r.y}, and it returned ${s1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: r.player, num: s1(r.pts) };
  });
  // D2 best counter pick made on draft day
  F.push(() => {
    const t = tops(P.filter((r) => r.cp && r.pick && r.active && r.pts > 0), (r) => r.pts);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The best counter pick made on draft day${soFar()}: ${r.player} took ${gname(r)} in ${r.y} and earned ${s1(r.pts)} points when it scored ${sc(r.cs)}${ip(r.y)}.`, gameKey: r.g, player: r.player, num: s1(r.pts) };
  });
  // D3 first-round flops
  F.push(() => {
    const a = DRAFT.filter((r) => Y(r.y).finished && round_(r) === 1);
    const bad = a.filter((r) => (r.cs != null && r.cs < 70) || !relIn(r));
    if (a.length < 5 || !bad.length) return null;
    const nr = bad.filter((r) => !relIn(r)).length;
    return { text: `${bad.length} of ${a.length} first-round picks in finished seasons flopped: ${bad.length - nr} scored below 70 and ${nr} never released that year.`, num: String(bad.length) };
  });
  // D4 average finish by draft slot
  F.push(() => {
    const rows = FIN.flatMap((y) => Y(y).pubs.filter((q) => q.draftPos).map((q) => ({ y, q })));
    const slots = [...by(rows, (x) => x.q.draftPos).entries()].filter(([, a]) => a.length >= 3).map(([k, a]) => ({ k, v: avg(a, (x) => x.q.rank), n: a.length }));
    const t = tops(slots, (x) => x.v, 1);
    const first = slots.find((x) => x.k === 1);
    if (t.length !== 1 || !first) return null;
    return { text: `Draft slot ${t[0].k} has the best average finish in finished seasons: ${n1(t[0].v)}. Drafting first averages ${n1(first.v)}.`, num: n1(t[0].v) };
  });
  // D5 best round on average
  F.push(() => {
    const a = DRAFT.filter((r) => Y(r.y).finished);
    const rounds = [...by(a, round_).entries()].filter(([, x]) => x.length >= 8).map(([k, x]) => ({ k, v: avg(x, (r) => r.pts) }));
    const t = tops(rounds, (x) => x.v);
    const r1 = rounds.find((x) => x.k === 1);
    if (t.length !== 1 || !r1 || t[0].k === 1) return null;
    return { text: `In finished seasons, round ${t[0].k} draft picks have returned the most on average, dropped picks included: ${n1(t[0].v)} points. First-round picks average ${n1(r1.v)}.`, num: n1(t[0].v) };
  });

  // ---- bids ----
  // B1 $1 bids
  F.push(() => {
    const a = STD.filter((r) => r.bid === 1);
    if (a.length < 5) return null;
    return { text: `${a.length} standard games were won with a $1 bid. Counting the ones later dropped, they averaged ${n1(avg(a, (r) => r.pts))} points each${ipRows(a)}.`, num: n1(avg(a, (r) => r.pts)) };
  });
  // B2 most expensive game that scored nothing or less
  F.push(() => {
    const t = tops(STD.filter((r) => r.bid != null && r.active && r.cs != null && r.pts <= 0), (r) => r.bid);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The most expensive dud${soFar()}: ${r.player} paid $${r.bid} for ${gname(r)} in ${r.y}, and it scored ${sc(r.cs)} for ${s1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: r.player, num: '$' + r.bid };
  });
  // B3 best points per dollar among $20+ bids
  F.push(() => {
    const t = tops(STD.filter((r) => r.bid >= 20 && r.active && r.cs != null), (r) => r.pts / r.bid);
    if (t.length !== 1 || t[0].pts <= 0) return null;
    const r = t[0];
    return { text: `The best value among bids of $20 or more${soFar()}: ${r.player}'s $${r.bid} on ${gname(r)} in ${r.y} returned ${s1(r.pts)} points, ${n1(r.pts / r.bid)} per dollar${ip(r.y)}.`, gameKey: r.g, player: r.player, num: n1(r.pts / r.bid) };
  });
  // B4 biggest overpay against the second bid
  F.push(() => {
    const wars = [];
    for (const y of YEARS) for (const s of Y(y).sets) for (const bids of by(s.bids.filter((b) => !b.cp && b.g && b.pl), (b) => b.g).values()) {
      const w = bids.find((b) => b.ok);
      const others = bids.filter((b) => b !== w && b.pl !== (w && w.pl));
      if (!w || !others.length) continue;
      wars.push({ y, w, second: Math.max(...others.map((b) => b.amt)), lo: others.find((b) => b.amt === Math.max(...others.map((o) => o.amt))) });
    }
    const t = tops(wars, (x) => x.w.amt - x.second);
    if (t.length !== 1 || t[0].w.amt - t[0].second <= 0) return null;
    const x = t[0];
    const row = P.find((r) => r.y === x.y && r.g === x.w.g && r.player === x.w.pl && !r.cp);
    const out = !row ? '' : !row.active ? ` ${x.w.pl} later dropped it.` : row.cs != null ? ` It returned ${s1(row.pts)} points.` : '';
    return { text: `The biggest overpay${soFar()}: ${x.w.pl} bid $${x.w.amt} on ${(game(x.w.g) || {}).n || 'a game'} in ${x.y}, $${x.w.amt - x.second} more than ${x.lo.pl}'s $${x.second}.${out}`, gameKey: x.w.g, player: x.w.pl, num: '$' + (x.w.amt - x.second) };
  });
  // B5 the player who loses bids most often
  F.push(() => {
    const rows = [...by(allBids, (b) => b.pl).entries()].filter(([, a]) => a.length >= 15).map(([k, a]) => ({ k, n: a.length, f: a.filter((b) => !b.ok).length }));
    const t = tops(rows, (x) => x.f / x.n);
    if (t.length !== 1) return null;
    const x = t[0];
    return { text: `${x.k} loses bids most often: ${x.f} of ${x.n} bids failed, ${Math.round((x.f / x.n) * 100)}%${ipAll()}.`, player: x.k, num: Math.round((x.f / x.n) * 100) + '%' };
  });
  // B6 week of the year with the most bids
  F.push(() => {
    const wk = new Map();
    for (const b of allBids) { const d = setDate(b.s); if (!d) continue; const w = Math.floor(dayOfYear(d, +d.slice(0, 4)) / 7); wk.set(w, (wk.get(w) || 0) + 1); }
    const t = tops([...wk.entries()], ([, n]) => n);
    if (t.length !== 1) return null;
    const start = new Date(Date.UTC(2001, 0, 1 + t[0][0] * 7)).toISOString().slice(0, 10);
    return { text: `Across all seasons, the busiest week for bids is the one starting ${dm(start)}: ${t[0][1]} bids${ipAll()}.`, num: String(t[0][1]) };
  });

  // ---- games ----
  // G1 best-reviewed pick of each season
  F.push(() => YEARS.map((y) => {
    const t = tops(uniqueGames(ACT.filter((r) => r.y === y && r.cs != null)), (r) => r.cs);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The best-reviewed pick of ${y}${open(y) ? ' so far' : ''} was ${gname(r)}, a ${sc(r.cs)}. ${r.player} had it, for ${s1(r.pts)} points${ip(y)}.`, gameKey: r.g, player: r.player, num: sc(r.cs) };
  }).filter(Boolean));
  // G2 lowest score someone kept all season
  F.push(() => {
    const t = tops(ACT.filter((r) => Y(r.y).finished && r.cs != null), (r) => r.cs, 1);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The lowest-scoring game anyone kept through a finished season: ${gname(r)}, which scored ${sc(r.cs)} for ${r.player} in ${r.y}. It cost ${n1(-r.pts)} points.`, gameKey: r.g, player: r.player, num: sc(r.cs) };
  });
  // G3 the game counter-picked most often
  F.push(() => {
    const t = tops([...by(CPS, (c) => (game(c.g) || {}).id || c.n.trim()).values()], (a) => a.length);
    if (t.length !== 1 || t[0].length < 2) return null;
    const a = t[0];
    return { text: `${a[0].n.trim()} is the league's favourite thing to bet against: counter-picked ${a.length} times, by ${list(uniq(a.map((c) => c.picker)))}.`, gameKey: a[a.length - 1].g, num: String(a.length) };
  });
  // G4 longest game name
  F.push(() => {
    const t = tops(uniqueGames(P), (r) => gname(r).length);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The longest game name the league has picked${soFar()} is "${gname(r)}", ${gname(r).length} characters. ${r.player} picked it in ${r.y}.`, gameKey: r.g, player: r.player, num: String(gname(r).length) };
  });
  // G5 December releases
  F.push(() => {
    const a = uniqueGames(ACT.filter((r) => r.cs != null && r.rd && +r.rd.slice(0, 4) === r.y && r.rd.slice(5, 7) === '12'));
    if (a.length < 3) return null;
    const t = tops(a, (r) => r.cs);
    if (t.length !== 1) return null;
    return { text: `${a.length} picked games scored after a December release, right at the end of their season. The best was ${gname(t[0])}, a ${sc(t[0].cs)} for ${t[0].player} in ${t[0].y}${ipRows(a)}.`, gameKey: t[0].g, player: t[0].player, num: String(a.length) };
  });
  // G6 earliest release of any picked game
  F.push(() => {
    const a = ACT.filter((r) => r.cs != null && r.rd && +r.rd.slice(0, 4) === r.y);
    const t = tops(a, (r) => dayOfYear(r.rd, r.y), 1);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `The earliest in the year any pick has come out: ${gname(r)}, on ${dm(r.rd)} (${r.y}). It scored ${s1(r.pts)} points for ${r.player}.`, gameKey: r.g, player: r.player, num: dm(r.rd) };
  });
  // G7 remakes and expansions against new games
  F.push(() => {
    const sg = uniqueGames(ACT.filter((r) => r.cs != null && r.game));
    const has = (r, ts) => r.game.tags.some((t) => ts.includes(t));
    const re = sg.filter((r) => has(r, ['Remake', 'Reimagining', 'Partial Remake']));
    const ex = sg.filter((r) => has(r, ['Expansion Pack']));
    const nw = sg.filter((r) => !has(r, ['Remake', 'Reimagining', 'Partial Remake', 'Expansion Pack']));
    if (re.length < 5 || ex.length < 5) return null;
    return { text: `Expansions picked by the league averaged ${n1(avg(ex, (r) => r.cs))} with critics, remakes ${n1(avg(re, (r) => r.cs))} and everything else ${n1(avg(nw, (r) => r.cs))}${ipRows(sg)}.`, num: n1(avg(ex, (r) => r.cs)) };
  });
  // G8 new franchises against sequels
  F.push(() => {
    const sg = uniqueGames(ACT.filter((r) => r.cs != null && r.game));
    const nf = sg.filter((r) => r.game.tags.includes('New Gaming Franchise'));
    const ng = sg.filter((r) => r.game.tags.includes('New Game') && !r.game.tags.includes('New Gaming Franchise'));
    if (nf.length < 10 || ng.length < 10) return null;
    return { text: `Brand-new franchises picked by the league averaged ${n1(avg(nf, (r) => r.cs))} with critics. New games in existing series averaged ${n1(avg(ng, (r) => r.cs))}${ipRows(sg)}.`, num: n1(avg(nf, (r) => r.cs)) };
  });

  // ---- seasons ----
  const seasonAvg = YEARS.map((y) => { const a = uniqueGames(ACT.filter((r) => r.y === y && r.cs != null)); return { y, n: a.length, v: avg(a, (r) => r.cs) }; }).filter((x) => x.n >= 10);
  // S1 best-reviewed season
  F.push(() => {
    const t = tops(seasonAvg, (x) => x.v);
    if (t.length !== 1) return null;
    return { text: `${t[0].y} was the league's best-reviewed season${soFar()}: its ${t[0].n} scored picks averaged ${n1(t[0].v)}${ip(t[0].y)}.`, num: n1(t[0].v) };
  });
  // S2 worst-reviewed season
  F.push(() => {
    const t = tops(seasonAvg, (x) => x.v, 1);
    if (t.length !== 1) return null;
    return { text: `${t[0].y} was the league's worst-reviewed season${soFar()}: its ${t[0].n} scored picks averaged ${n1(t[0].v)}${ip(t[0].y)}.`, num: n1(t[0].v) };
  });
  // S3 most negative-scoring games in a season
  F.push(() => {
    const rows = YEARS.map((y) => ({ y, a: ACT.filter((r) => r.y === y && r.cs != null && r.pts < 0) }));
    const t = tops(rows, (x) => x.a.length);
    if (t.length !== 1 || t[0].a.length < 3) return null;
    return { text: `${t[0].y} had the most picks score negative points${soFar()}: ${t[0].a.length} of them${ip(t[0].y)}.`, num: String(t[0].a.length) };
  });
  // S4/S5 tightest and widest gap from first to last
  const spreads = FIN.map((y) => { const p = pubs(y); return { y, v: p[0].pts - p[p.length - 1].pts, last: p[p.length - 1].player }; });
  F.push(() => {
    const t = tops(spreads, (x) => x.v, 1);
    if (t.length !== 1) return null;
    return { text: `The tightest finished season was ${t[0].y}: only ${n1(t[0].v)} points separated first from last.`, num: n1(t[0].v) };
  });
  F.push(() => {
    const t = tops(spreads, (x) => x.v);
    if (t.length !== 1) return null;
    return { text: `The most spread-out finished season was ${t[0].y}: ${n1(t[0].v)} points between first and ${t[0].last} in last.`, player: t[0].last, num: n1(t[0].v) };
  });
  // Replay by release date: leader after each date
  const replay = (y) => {
    const ev = timeline(y);
    const tot = new Map(), leaders = [];
    for (const [date, a] of by(ev, (e) => e.date).entries()) {
      for (const e of a) tot.set(e.player, (tot.get(e.player) || 0) + e.pts);
      const t = tops([...tot.entries()], ([, v]) => v);
      leaders.push({ date, leader: t.length === 1 ? t[0][0] : null });
    }
    return leaders;
  };
  // S6 lead changes
  F.push(() => {
    const rows = YEARS.map((y) => {
      let prev = null, n = 0;
      for (const l of replay(y)) { if (!l.leader) continue; if (prev && l.leader !== prev) n++; prev = l.leader; }
      return { y, n };
    });
    const t = tops(rows, (x) => x.n);
    if (t.length !== 1 || t[0].n < 2) return null;
    return { text: `Placing points on release dates, ${t[0].y} had the most lead changes${soFar()}: the lead changed hands ${t[0].n} times${ip(t[0].y)}.`, num: String(t[0].n) };
  });
  // S7 latest date a champion took the lead for good
  F.push(() => {
    const rows = FIN.map((y) => {
      const champ = pubs(y)[0].player, ls = replay(y);
      if (!ls.length || ls[ls.length - 1].leader !== champ) return null;
      let k = ls.length - 1;
      while (k > 0 && ls[k - 1].leader === champ) k--;
      return { y, champ, date: ls[k].date, d: dayOfYear(ls[k].date, y) };
    }).filter(Boolean);
    const t = tops(rows, (x) => x.d);
    if (t.length !== 1) return null;
    return { text: `Placing points on release dates, ${t[0].champ} only took the ${t[0].y} lead for good on ${dm(t[0].date)}. No champion has left it later.`, player: t[0].champ, num: dm(t[0].date) };
  });
  // S8 biggest one-day haul from two or more games
  F.push(() => {
    const days = [];
    for (const y of YEARS) for (const [k, a] of by(timeline(y), (e) => e.player + '|' + e.date).entries()) if (a.length >= 2) days.push({ y, player: a[0].player, date: a[0].date, v: sum(a, (e) => e.pts), n: a.length });
    const t = tops(days, (x) => x.v);
    if (t.length !== 1) return null;
    const x = t[0];
    return { text: `The biggest haul from several games released the same day${soFar()}: ${x.player} gained ${s1(x.v)} points from ${x.n} games on ${dm(x.date)} ${x.y}${ip(x.y)}.`, player: x.player, num: s1(x.v) };
  });

  // ---- records ----
  // R1 best single game by how it was acquired
  F.push(() => {
    const d = tops(ACT.filter((r) => r.how === 'draft' && r.pts > 0), (r) => r.pts), b = tops(ACT.filter((r) => r.how === 'bid' && r.pts > 0), (r) => r.pts), c = tops(CPS.filter((x) => x.active && x.pts > 0), (x) => x.pts);
    if (d.length !== 1 || b.length !== 1 || c.length !== 1) return null;
    return { text: `The best bid ever${soFar()} was ${gname(b[0])} for ${b[0].player}: ${s1(b[0].pts)} points. The best counter pick earned ${s1(c[0].pts)}, by ${c[0].picker} against ${c[0].n.trim()}${ipAll()}.`, gameKey: b[0].g, player: b[0].player, num: s1(b[0].pts) };
  });
  // R2 consecutive titles
  F.push(() => {
    const ch = FIN.map((y) => pubs(y)[0].player);
    if (ch.length < 3) return null;
    let best = 1, run = 1;
    for (let i = 1; i < ch.length; i++) { run = ch[i] === ch[i - 1] ? run + 1 : 1; best = Math.max(best, run); }
    if (best === 1) {
      const champs = uniq(ch);
      return { text: `Nobody has won two titles in a row in ${ch.length} finished seasons.` + (champs.length === 2 ? ` ${champs[0]} and ${champs[1]} have taken turns: ${list(FIN.map((y, i) => `${ch[i]} ${y}`))}.` : '') };
    }
    return { text: `The longest title streak is ${best} in a row.` };
  });
  // R3 most top-three finishes
  F.push(() => {
    const rows = PL.map((p) => ({ p, n: finOf(p).filter((y) => pubAt(y, p).rank <= 3).length, of: finOf(p).length })).filter((x) => x.of);
    const t = tops(rows, (x) => x.n);
    if (!t.length || t.length > 2 || t[0].n < 3) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.p))} have each finished in the top three ${t[0].n} times, more than anyone else.`, num: String(t[0].n) };
    return { text: `${t[0].p} has finished in the top three in ${t[0].n} of ${t[0].of} finished seasons, more than anyone else.`, player: t[0].p, num: String(t[0].n) };
  });
  // R4 players who have never finished last
  F.push(() => PL.map((p) => {
    const ys = finOf(p);
    if (ys.length < 3 || ys.some((y) => pubAt(y, p).rank === nSeasonPlayers(y))) return null;
    const worst = Math.max(...ys.map((y) => pubAt(y, p).rank));
    return { text: `${p} has never finished last in ${ys.length} finished seasons played. Their worst finish is ${fmt.ord(worst)}.`, player: p, num: String(ys.length) };
  }).filter(Boolean));
  // R5 players who have never won
  F.push(() => PL.map((p) => {
    const ys = finOf(p);
    if (ys.length < 2 || ys.some((y) => pubAt(y, p).rank === 1)) return null;
    const best = tops(ys, (y) => pubAt(y, p).rank, 1);
    return { text: `${p} has not won a title in ${ys.length} finished seasons played. Their best finish is ${fmt.ord(pubAt(best[0], p).rank)}, in ${list(best.map(String))}.`, player: p, num: String(ys.length) };
  }).filter(Boolean));

  // ---- draft timing, other leagues, re-picks, bidding ----
  /** 403 -> "6 minutes 43 seconds"; 3720 -> "1 hour 2 minutes". Rounds to the second first. */
  const dur = (sec) => {
    const t = Math.round(sec), hh = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60;
    return [hh && pl(hh, 'hour'), mm && pl(mm, 'minute'), (ss || !t) && pl(ss, 'second')].filter(Boolean).join(' ');
  };
  /** Date of a processing run from its name ("Drop/Bid Processing (Saturday, 22 June 2024)"), as "22 June 2024". */
  const setWhen = (s) => {
    const m1 = /\(\w+,\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\)/.exec(s.name || '');
    if (m1) return `${+m1[1]} ${m1[2]} ${m1[3]}`;
    const m2 = /\(\w+,\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\)/.exec(s.name || '');
    if (m2) return `${+m2[2]} ${m2[1]} ${m2[3]}`;
    return fmt.date(s.t);
  };

  // Time taken over each draft pick: the gap since the pick before it, in the same season.
  // Only counted when the pick before has the previous number (no hole in the draft) and the gap is under an hour.
  const clockDeltas = [];
  for (const y of YEARS) {
    const picks = P.filter((r) => r.y === y && r.pick && r.ts).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    for (let i = 1; i < picks.length; i++) {
      const prev = picks[i - 1], cur = picks[i];
      const adjacent = (prev.cp === cur.cp && cur.pick === prev.pick + 1) || (!prev.cp && cur.cp && cur.pick === 1);
      if (!adjacent) continue;
      const dt = (Date.parse(cur.ts) - Date.parse(prev.ts)) / 1000;
      if (dt > 0 && dt < 3600) clockDeltas.push({ y, player: cur.player, dt, n: gname(cur), cp: cur.cp, pick: cur.pick, g: cur.g });
    }
  }
  const clockStats = [...by(clockDeltas, (x) => x.player).entries()]
    .filter(([, a]) => a.length >= 5)
    .map(([k, a]) => ({ k, a, avg: avg(a, (x) => x.dt) }));

  // X1 fastest drafter
  F.push(() => {
    const t = tops(clockStats, (x) => x.avg, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} draft the fastest${soFar()}: ${n1(t[0].avg)} seconds per pick on average. Each pick is timed from the one before it${ipAll()}.`, num: n1(t[0].avg) + ' seconds' };
    const m = t[0];
    return { text: `${m.k} drafts the fastest${soFar()}: ${n1(m.avg)} seconds per pick on average, over ${pl(m.a.length, 'pick')}. Each pick is timed from the one before it${ipAll()}.`, player: m.k, num: n1(m.avg) + ' seconds' };
  });

  // X2 slowest drafter
  F.push(() => {
    const t = tops(clockStats, (x) => x.avg);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} take the longest to draft${soFar()}: ${n1(t[0].avg)} seconds per pick on average. Each pick is timed from the one before it${ipAll()}.`, num: n1(t[0].avg) + ' seconds' };
    const m = t[0];
    return { text: `${m.k} takes the longest to draft${soFar()}: ${n1(m.avg)} seconds per pick on average, over ${pl(m.a.length, 'pick')}. Each pick is timed from the one before it${ipAll()}.`, player: m.k, num: n1(m.avg) + ' seconds' };
  });

  // X3 longest time over one draft pick
  F.push(() => {
    const t = tops(clockDeltas, (x) => x.dt);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The longest anyone has taken over one draft pick${soFar()} is ${dur(t[0].dt)}, by ${list(t.map((x) => `${x.player} for ${x.n} (${x.y})`))}${ipRows(t)}.`, num: dur(t[0].dt) };
    const m = t[0];
    return { text: `The longest anyone has taken over one draft pick${soFar()} is ${dur(m.dt)}. ${m.player} took ${m.n} with ${m.cp ? 'counter pick' : 'pick'} ${m.pick} in ${m.y}${ip(m.y)}.`, gameKey: m.g, player: m.player, num: dur(m.dt) };
  });

  // X4 quickest draft (standard picks, first to last; drafts with a break of an hour or more are left out)
  F.push(() => {
    const sessions = [];
    for (const y of YEARS) {
      const sp = P.filter((r) => r.y === y && !r.cp && r.pick && r.ts).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      if (sp.length < 2) continue;
      let maxGap = 0;
      for (let i = 1; i < sp.length; i++) maxGap = Math.max(maxGap, (Date.parse(sp[i].ts) - Date.parse(sp[i - 1].ts)) / 1000);
      if (maxGap > 3600) continue;
      sessions.push({ y, dur: (Date.parse(sp[sp.length - 1].ts) - Date.parse(sp[0].ts)) / 1000, n: sp.length });
    }
    const t = tops(sessions, (x) => x.dur, 1);
    if (!t.length) return null;
    const out = YEARS.filter((y) => !sessions.some((x) => x.y === y));
    const left = out.length ? ` Drafts with a break of more than an hour are left out: ${list(out.map(String))}.` : '';
    if (t.length > 1) return { text: `The quickest drafts${soFar()} took ${dur(t[0].dur)} each: ${list(t.map((x) => String(x.y)))}${ipYears(t.map((x) => x.y))}.${left}`, num: dur(t[0].dur) };
    const m = t[0];
    return { text: `The quickest draft${soFar()} was ${m.y}: ${m.n} standard picks in ${dur(m.dur)}${ip(m.y)}.${left}`, num: dur(m.dur) };
  });

  // X5/X6 least and most popular rosters: average share of Fantasy Critic leagues that picked each kept standard game
  const pctStats = [...by(ACT.filter((r) => r.game && r.game.pct != null), (r) => r.player).entries()]
    .filter(([, a]) => a.length >= 10)
    .map(([k, a]) => ({ k, n: a.length, v: avg(a, (r) => r.game.pct) }));
  F.push(() => {
    const t = tops(pctStats, (x) => x.v, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} pick the least popular games${soFar()}. On average, the games they kept were picked by ${n1(t[0].v * 100)}% of Fantasy Critic leagues${ipAll()}.`, num: n1(t[0].v * 100) + '%' };
    const m = t[0];
    return { text: `${m.k} picks the least popular games${soFar()}. On average, the ${m.n} games they kept were picked by ${n1(m.v * 100)}% of Fantasy Critic leagues${ipAll()}.`, player: m.k, num: n1(m.v * 100) + '%' };
  });
  F.push(() => {
    const t = tops(pctStats, (x) => x.v);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} pick the most popular games${soFar()}. On average, the games they kept were picked by ${n1(t[0].v * 100)}% of Fantasy Critic leagues${ipAll()}.`, num: n1(t[0].v * 100) + '%' };
    const m = t[0];
    return { text: `${m.k} picks the most popular games${soFar()}. On average, the ${m.n} games they kept were picked by ${n1(m.v * 100)}% of Fantasy Critic leagues${ipAll()}.`, player: m.k, num: n1(m.v * 100) + '%' };
  });

  // X7 least-picked game (across Fantasy Critic) that scored 80 or more for someone here
  const gems80 = ACT.filter((r) => r.cs != null && r.cs >= 80 && r.game && r.game.pct != null);
  F.push(() => {
    const t = tops(gems80, (r) => r.game.pct, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `Only ${n1(t[0].game.pct * 100)}% of Fantasy Critic leagues picked ${list(t.map((r) => `${gname(r)} (${r.player}, ${r.y})`))}. No rarer game has scored 80 or more in the league${soFar()}${ipRows(t)}.`, num: n1(t[0].game.pct * 100) + '%' };
    const r = t[0];
    return { text: `Only ${n1(r.game.pct * 100)}% of Fantasy Critic leagues picked ${gname(r)}, the rarest game to score 80 or more in the league${soFar()}. ${r.player} had it in ${r.y}, and it scored ${sc(r.cs)} for ${s1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: r.player, num: n1(r.game.pct * 100) + '%' };
  });

  // X8 each player's rarest game that scored 80 or more
  F.push(() => PL.map((p) => {
    const t = tops(gems80.filter((r) => r.player === p), (r) => r.game.pct, 1);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${p}'s rarest games to score 80 or more${soFar()} were each picked by ${n1(t[0].game.pct * 100)}% of Fantasy Critic leagues: ${list(t.map((r) => `${gname(r)} (${r.y})`))}${ipRows(t)}.`, player: p, num: n1(t[0].game.pct * 100) + '%' };
    const r = t[0];
    return { text: `${p}'s rarest game to score 80 or more${soFar()} is ${gname(r)} (${r.y}). Only ${n1(r.game.pct * 100)}% of Fantasy Critic leagues picked it, and it scored ${sc(r.cs)} for ${s1(r.pts)} points${ip(r.y)}.`, gameKey: r.g, player: p, num: n1(r.game.pct * 100) + '%' };
  }).filter(Boolean));

  // X9/X10 draft picks furthest from where other Fantasy Critic leagues took the game (average draft position).
  // Every drafted standard game counts, including ones dropped later.
  const adpPicks = STD.filter((r) => r.pick && r.game && r.game.adp != null);
  const adpTail = (r) => (!r.active ? `it was later dropped${ip(r.y)}.`
    : r.cs != null ? `it scored ${sc(r.cs)} for ${s1(r.pts)} points${ip(r.y)}.`
    : open(r.y) ? `it has not scored yet${ip(r.y)}.` : `it did not score that season.`);
  F.push(() => {
    const t = tops(adpPicks, (r) => r.pick - r.game.adp);
    if (!t.length || t[0].pick - t[0].game.adp <= 0) return null;
    if (t.length > 1) return { text: `The biggest draft bargains${soFar()} each came ${n1(t[0].pick - t[0].game.adp)} picks later than in other Fantasy Critic leagues: ${list(t.map((r) => `${r.player} with ${gname(r)} (${r.y})`))}${ipRows(t)}.`, num: n1(t[0].pick - t[0].game.adp) };
    const r = t[0];
    return { text: `The biggest draft bargain${soFar()}: ${r.player} took ${gname(r)} at pick ${r.pick} in ${r.y}. Other Fantasy Critic leagues took it at pick ${n1(r.game.adp)} on average, and ${adpTail(r)}`, gameKey: r.g, player: r.player, num: 'pick ' + r.pick };
  });
  F.push(() => {
    const t = tops(adpPicks, (r) => r.game.adp - r.pick);
    if (!t.length || t[0].game.adp - t[0].pick <= 0) return null;
    if (t.length > 1) return { text: `The picks furthest ahead of other Fantasy Critic leagues${soFar()} each came ${n1(t[0].game.adp - t[0].pick)} picks sooner: ${list(t.map((r) => `${r.player} with ${gname(r)} (${r.y})`))}${ipRows(t)}.`, num: n1(t[0].game.adp - t[0].pick) };
    const r = t[0];
    return { text: `The pick furthest ahead of other leagues${soFar()}: ${r.player} took ${gname(r)} at pick ${r.pick} in ${r.y}. Other Fantasy Critic leagues took it at pick ${n1(r.game.adp)} on average, and ${adpTail(r)}`, gameKey: r.g, player: r.player, num: 'pick ' + r.pick };
  });

  // X11 picking the same game again the next season (dropped picks included)
  F.push(() => {
    const counts = new Map(), bestRun = new Map();
    for (const rows of by(STD, (r) => (r.game && r.game.id) || gname(r).toLowerCase()).values()) {
      for (const [plName, prows] of by(rows, (r) => r.player).entries()) {
        const ys = uniq(prows.map((r) => r.y)).sort((a, b) => a - b);
        let pairs_ = 0, run = 1, maxRun = 1, runEnd = ys[0];
        for (let i = 1; i < ys.length; i++) {
          if (ys[i] === ys[i - 1] + 1) {
            pairs_++;
            run++;
            if (run > maxRun) { maxRun = run; runEnd = ys[i]; }
          } else {
            run = 1;
          }
        }
        if (!pairs_) continue;
        counts.set(plName, (counts.get(plName) || 0) + pairs_);
        const cur = bestRun.get(plName);
        if (!cur || maxRun > cur.len) {
          const latest = prows.find((r) => r.y === runEnd) || prows[prows.length - 1];
          bestRun.set(plName, { len: maxRun, from: runEnd - maxRun + 1, to: runEnd, name: gname(latest), g: latest.g });
        }
      }
    }
    const rows = [...counts.entries()].map(([k, n]) => ({ k, n, run: bestRun.get(k) }));
    const t = tops(rows, (x) => x.n);
    if (!t.length) return null;
    if (t.length > 1) return { text: `${who(t.map((x) => x.k))} have each picked a game again the season after picking it ${pl(t[0].n, 'time')}, more than anyone${soFar()}${ipAll()}.`, num: pl(t[0].n, 'time') };
    const m = t[0];
    const extra = m.run && m.run.len >= 3 ? ` They picked ${m.run.name} in ${m.run.len} seasons in a row, ${m.run.from} to ${m.run.to}.` : '';
    return { text: `${m.k} has picked a game again the season after picking it ${pl(m.n, 'time')}, more than anyone${soFar()}${ipAll()}.${extra}`, player: m.k, gameKey: m.run && m.run.len >= 3 ? m.run.g : undefined, num: pl(m.n, 'time') };
  });

  // X12 best game picked up the season after another player had it
  F.push(() => {
    const byIdYear = by(ACT, (r) => `${(r.game && r.game.id) || gname(r).toLowerCase()}|${r.y}`);
    const moves = [];
    for (const r of ACT) {
      if (r.cs == null || r.pts <= 0) continue;
      const gid = (r.game && r.game.id) || gname(r).toLowerCase();
      const prev = uniq((byIdYear.get(`${gid}|${r.y - 1}`) || []).filter((o) => o.player !== r.player).map((o) => o.player));
      if (prev.length) moves.push({ r, prev });
    }
    const t = tops(moves, (x) => x.r.pts);
    if (!t.length) return null;
    if (t.length > 1) return { text: `The best games picked up the season after someone else had them${soFar()} each earned ${s1(t[0].r.pts)} points: ${list(t.map((x) => `${gname(x.r)}, ${who(x.prev)} in ${x.r.y - 1} then ${x.r.player} in ${x.r.y}`))}${ipRows(t.map((x) => x.r))}.`, num: s1(t[0].r.pts) };
    const x = t[0];
    return { text: `${gname(x.r)} is the best game${soFar()} that anyone picked up the season after someone else had it. ${who(x.prev)} had it in ${x.r.y - 1}, and it scored ${sc(x.r.cs)} for ${x.r.player} in ${x.r.y}: ${s1(x.r.pts)} points${ip(x.r.y)}.`, gameKey: x.r.g, player: x.r.player, num: s1(x.r.pts) };
  });

  // X13 latest bid before a processing run (bid timestamp to the run's timestamp)
  F.push(() => {
    const timed = allBids
      .filter((b) => b.ts && b.s && b.s.t)
      .map((b) => ({ b, y: b.y, dt: (Date.parse(b.s.t) - Date.parse(b.ts)) / 1000 }))
      .filter((x) => x.dt > 0);
    const t = tops(timed, (x) => x.dt, 1);
    if (!t.length) return null;
    const gn = (b) => ((game(b.g) || {}).n || 'a game').trim();
    const gap = (dt) => dur(Math.round(dt / 60) * 60);
    if (t.length > 1) return { text: `The latest bids anyone has placed${soFar()} came ${gap(t[0].dt)} before the bids were processed: ${list(t.map((x) => `${x.b.pl}'s $${x.b.amt} on ${gn(x.b)} (${x.y})`))}${ipYears(t.map((x) => x.y))}.`, num: gap(t[0].dt) };
    const x = t[0];
    return { text: `The latest bid anyone has placed${soFar()}: ${x.b.pl} bid $${x.b.amt} on ${gn(x.b)} in ${x.y}, ${gap(x.dt)} before the bids were processed. The bid ${x.b.ok ? 'won' : 'lost'}${ip(x.y)}.`, gameKey: x.b.g, player: x.b.pl, num: gap(x.dt) };
  });

  // X14 most bids by one publisher on one bidding night
  F.push(() => {
    const nights = [];
    for (const y of YEARS) for (const s of Y(y).sets) {
      for (const [plName, a] of by(s.bids.filter((b) => b.pl), (b) => b.pl).entries()) {
        nights.push({ y, s, pl: plName, count: a.length, won: a.filter((b) => b.ok).length });
      }
    }
    const t = tops(nights, (x) => x.count);
    if (!t.length || t[0].count < 2) return null;
    const n = t[0].count;
    if (t.length > 1) return { text: `The most bids anyone has made on one bidding night${soFar()} is ${n}, by ${list(t.map((x) => `${x.pl} on ${setWhen(x.s)}`))}${ipYears(t.map((x) => x.y))}.`, num: String(n) };
    const m = t[0];
    return { text: `${m.pl} made ${pl(n, 'bid')} on ${setWhen(m.s)}, the most anyone has made on one bidding night${soFar()}. ${m.won} of them won${ip(m.y)}.`, player: m.pl, num: pl(n, 'bid') };
  });

  // X15 bids that named a game to drop if they won (conditional drops)
  F.push(() => {
    const cdBids = allBids.filter((b) => b.cd);
    if (!cdBids.length) return null;
    const won = cdBids.filter((b) => b.ok).length;
    const head = `${pl(cdBids.length, 'bid')} ${cdBids.length === 1 ? 'has' : 'have'} named a game to drop if the bid won, and ${won} of them won${ipAll()}.`;
    const scored = cdBids
      .map((b) => ({ b, cs: b.cd.cs ?? (game(b.cd.g) ? game(b.cd.g).cs : null) }))
      .filter((x) => x.cs != null);
    const best = tops(scored, (x) => x.cs);
    if (best.length === 1) {
      const x = best[0], target = game(x.b.g) || {};
      const tName = (target.n || 'another game').trim() + (target.cs != null ? ` (${sc(target.cs)})` : '');
      const how = x.b.ok ? `which ${x.b.pl} dropped in ${x.b.y} for a $${x.b.amt} bid on ${tName}` : `which ${x.b.pl} offered in ${x.b.y} with a $${x.b.amt} bid on ${tName} that lost`;
      return { text: `${head} The highest-scoring game put up this way was ${x.b.cd.n.trim()} (${sc(x.cs)}), ${how}.`, gameKey: x.b.cd.g, player: x.b.pl, num: pl(cdBids.length, 'bid') };
    }
    const topUser = tops([...by(cdBids, (b) => b.pl).entries()], ([, a]) => a.length);
    if (!topUser.length) return { text: head, num: pl(cdBids.length, 'bid') };
    const uTail = topUser.length > 1 ? `${who(topUser.map(([k]) => k))} did it the most, ${topUser[0][1].length} times each.` : `${topUser[0][0]} did it the most: ${topUser[0][1].length} times.`;
    return { text: `${head} ${uTail}`, player: topUser.length === 1 ? topUser[0][0] : undefined, num: pl(cdBids.length, 'bid') };
  });

  // X16 biggest fall from peak hype factor (hype factor is the latest value in the export, not dated)
  F.push(() => {
    const hd = uniqueGames(ACT.filter((r) => r.game && r.game.peak != null && r.game.hype != null));
    const t = tops(hd, (r) => r.game.peak - r.game.hype);
    if (!t.length || t[0].game.peak - t[0].game.hype <= 0) return null;
    if (t.length > 1) return { text: `${list(t.map((r) => `${gname(r)} (${r.player}, ${r.y})`))} have each fallen ${n1(t[0].game.peak - t[0].game.hype)} below their peak hype factor, the most of any game the league kept${soFar()}${ipRows(t)}.`, num: n1(t[0].game.peak - t[0].game.hype) };
    const r = t[0];
    return { text: `${gname(r)}'s hype factor has dropped from a peak of ${n1(r.game.peak)} to ${n1(r.game.hype)}, the biggest fall of any game the league kept${soFar()}. ${r.player} had it in ${r.y}${ip(r.y)}.`, gameKey: r.g, player: r.player, num: n1(r.game.peak) };
  });

  // X18 largest share of brand-new franchises (New Gaming Franchise tag) among kept standard games
  F.push(() => {
    const rows = PL.map((p) => {
      const a = ACT.filter((r) => r.player === p && r.game);
      if (a.length < 10) return null;
      const nf = a.filter((r) => r.game.tags.includes('New Gaming Franchise')).length;
      return { p, nf, n: a.length, v: nf / a.length };
    }).filter(Boolean);
    const t = tops(rows, (x) => x.v);
    if (!t.length || !t[0].nf) return null;
    const pct = Math.round(t[0].v * 100);
    if (t.length > 1) return { text: `${who(t.map((x) => x.p))} pick the most brand-new series${soFar()}: ${pct}% of the games they kept start a new franchise${ipAll()}.`, num: pct + '%' };
    const m = t[0];
    return { text: `${m.p} picks the most brand-new series${soFar()}. ${m.nf} of the ${m.n} games they kept (${pct}%) start a new franchise${ipAll()}.`, player: m.p, num: pct + '%' };
  });

  // X19 largest share of remakes, reimaginings and expansion packs among kept standard games
  F.push(() => {
    const RE = ['Remake', 'Reimagining', 'Partial Remake'];
    const rows = PL.map((p) => {
      const a = ACT.filter((r) => r.player === p && r.game);
      if (a.length < 10) return null;
      const re = a.filter((r) => r.game.tags.some((tg) => RE.includes(tg))).length;
      const ex = a.filter((r) => r.game.tags.includes('Expansion Pack')).length;
      const cnt = a.filter((r) => r.game.tags.some((tg) => RE.includes(tg) || tg === 'Expansion Pack')).length;
      return { p, cnt, re, ex, n: a.length, v: cnt / a.length };
    }).filter(Boolean);
    const t = tops(rows, (x) => x.v);
    if (!t.length || !t[0].cnt) return null;
    const pct = Math.round(t[0].v * 100);
    if (t.length > 1) return { text: `${who(t.map((x) => x.p))} pick the most remakes and expansion packs${soFar()}: ${pct}% of the games they kept${ipAll()}.`, num: pct + '%' };
    const m = t[0];
    const split = m.re + m.ex === m.cnt ? ` That is ${pl(m.re, 'remake or reimagining', 'remakes or reimaginings')} and ${pl(m.ex, 'expansion pack')}${ipAll()}.` : '';
    return { text: `${m.p} picks the most remakes and expansion packs${soFar()}: ${m.cnt} of the ${m.n} games they kept (${pct}%)${split ? '' : ipAll()}.${split}`, player: m.p, num: pct + '%' };
  });

  // ===================== trivia and surprises =====================
  const titleKey = (r) => (r.game && r.game.id) || gname(r).toLowerCase();
  const byTitle = (rows) => [...by(rows, titleKey).values()].map((a) => a[0]);
  const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const wd = (iso) => new Date(iso.slice(0, 10) + 'T00:00:00Z').getUTCDay();
  // Kept standard games that came out during their season, with a release date in that season's year.
  const relRows = uniqueGames(ACT.filter((r) => r.cs != null && r.rd && +r.rd.slice(0, 4) === r.y));
  const p2 = (v) => (Math.round(v * 100 + EPS) / 100).toFixed(2);

  // T1 shortest game name
  F.push(() => {
    const t = byTitle(tops(P, (r) => gname(r).length, 1));
    if (!t.length) return null;
    const n = gname(t[0]).length;
    if (t.length > 1) return { text: `The shortest game names the league has picked${soFar()} are ${n} characters long: ${list(t.map((r) => `${gname(r)} (${r.player}, ${r.y})`))}.`, num: `${n} characters` };
    const r = t[0];
    return { text: `The shortest game name the league has picked${soFar()} is "${gname(r)}", ${n} characters. ${r.player} picked it in ${r.y}.`, gameKey: r.g, player: r.player, num: `${n} characters` };
  });

  // T2 release weekday: the rarest weekday that has any games, and the most common one
  F.push(() => {
    if (relRows.length < 20) return null;
    const cnt = WEEKDAY.map((_, d) => relRows.filter((r) => wd(r.rd) === d));
    const most = tops(WEEKDAY.map((_, d) => d), (d) => cnt[d].length);
    const used = WEEKDAY.map((_, d) => d).filter((d) => cnt[d].length);
    const rare = tops(used, (d) => cnt[d].length, 1);
    if (rare.length !== 1 || most.length !== 1 || cnt[rare[0]].length > 2) return null;
    const d = rare[0], rows = cnt[d], none = WEEKDAY.filter((_, k) => !cnt[k].length);
    const named = rows.length === 1 ? `only one has come out on a ${WEEKDAY[d]}: ${gname(rows[0])} (${rows[0].player}, ${rows[0].y})` : `only two have come out on a ${WEEKDAY[d]}: ${list(rows.map((r) => `${gname(r)} (${r.player}, ${r.y})`))}`;
    const zero = none.length ? ` None came out on a ${list(none)}.` : '';
    return { text: `Of ${relRows.length} kept games that came out during their season, ${named}. ${WEEKDAY[most[0]]} has ${cnt[most[0]].length}.${zero}${ipRows(relRows)}`, gameKey: rows.length === 1 ? rows[0].g : undefined, player: rows.length === 1 ? rows[0].player : undefined, num: rows.length === 1 ? 'only one' : 'only two' };
  });

  // T3 Friday the 13th releases
  F.push(() => {
    const rows = relRows.filter((r) => wd(r.rd) === 5 && r.rd.slice(8, 10) === '13');
    if (!rows.length) return null;
    const neg = rows.filter((r) => r.pts < 0).length;
    const tail = neg === 0 ? (rows.length === 1 ? ' It still earned points.' : ' Every one of them earned points.') : neg === rows.length ? (rows.length === 1 ? ' It lost points.' : ' Every one of them lost points.') : ` ${neg} of them lost points.`;
    const head = rows.length === 1 ? 'One kept game has come out on a Friday the 13th' : `${pl(rows.length, 'kept game')} have come out on a Friday the 13th`;
    return { text: `${head}${soFar()}: ${list(rows.map((r) => `${gname(r)} (${r.player}, ${sc(r.cs)})`))}.${tail}${ipRows(rows)}`, gameKey: rows.length === 1 ? rows[0].g : undefined, num: rows.length === 1 ? 'One' : pl(rows.length, 'kept game') };
  });

  // T4 two finished season totals closest to each other
  F.push(() => {
    const s = FIN.flatMap((y) => Y(y).pubs.map((q) => ({ y, p: q.player, v: q.pts })));
    const pairs_ = [];
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) pairs_.push({ a: s[i], b: s[j], d: Math.abs(s[i].v - s[j].v) });
    const t = tops(pairs_, (x) => x.d, 1);
    if (t.length !== 1) return null;
    const { a, b, d } = t[0];
    const [hi, lo] = a.v >= b.v ? [a, b] : [b, a];
    return { text: `${hi.p}'s ${hi.y} total (${p2(hi.v)}) and ${lo.p}'s ${lo.y} total (${p2(lo.v)}) are ${p2(d)} points apart, the closest two finished-season totals in league history.`, player: hi.p, num: `${p2(d)} points` };
  });

  // T5 the non-champion whose total would have won the most other finished seasons
  F.push(() => {
    const champs = FIN.map((y) => ({ y, c: pubs(y)[0] }));
    const rows = FIN.flatMap((y) => pubs(y).slice(1).map((q) => ({ y, q, beat: champs.filter((c) => c.y !== y && q.pts > c.c.pts) })));
    const t = tops(rows.filter((x) => x.beat.length), (x) => x.beat.length);
    if (!t.length) return null;
    if (t.length > 1) {
      const sameBeat = uniq(t.map((x) => x.beat.map((c) => c.y).join())).length === 1;
      return { text: `${list(t.map((x) => `${x.q.player}'s ${n1(x.q.pts)} points (${fmt.ord(x.q.rank)} in ${x.y})`))} did not win the title. Each total would have won ${sameBeat ? list(t[0].beat.map((c) => String(c.y))) : pl(t[0].beat.length, 'other season')}.`, num: false };
    }
    const x = t[0];
    return { text: `${x.q.player} scored ${n1(x.q.pts)} points in ${x.y} and finished ${fmt.ord(x.q.rank)}. That total would have won ${list(x.beat.map((c) => String(c.y)))}.`, player: x.q.player, num: n1(x.q.pts) };
  });

  // T6 one game worth more than whole finished seasons
  F.push(() => {
    const t = tops(ACT.filter((r) => r.pts > 0), (r) => r.pts);
    if (t.length !== 1) return null;
    const g = t[0];
    const less = FIN.flatMap((y) => Y(y).pubs.filter((q) => q.pts < g.pts).map((q) => ({ y, q }))).sort((a, b) => a.q.pts - b.q.pts);
    if (!less.length) return null;
    return { text: `${gname(g)} alone earned ${n1(g.pts)} points for ${g.player} in ${g.y}. ${less.length === 1 ? 'One whole finished season' : pl(less.length, 'whole finished season')} ended with fewer: ${list(less.map((x) => `${x.q.player} in ${x.y} (${n1(x.q.pts)})`))}${ip(g.y)}.`, gameKey: g.g, player: g.player, num: n1(g.pts) };
  });

  // T7 the longest wait: titles on rosters in three or more seasons (every row: drafted, bid, counter-picked, dropped)
  F.push(() => {
    const out = [];
    for (const rows of by(P, titleKey).values()) {
      const ys = uniq(rows.map((r) => r.y)).sort((a, b) => a - b);
      if (ys.length < 3) continue;
      const nStd = rows.filter((r) => !r.cp).length, nCp = rows.filter((r) => r.cp).length;
      const scored = rows.filter((r) => r.cs != null).sort((a, b) => a.y - b.y)[0];
      const net = sum(rows.filter((r) => r.active), (r) => r.pts);
      const latest = rows.sort((a, b) => b.y - a.y)[0];
      const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times');
      const parts = [times(nStd) + ' as a pick'];
      if (nCp) parts.push(times(nCp) + ' as a counter pick');
      const end = scored
        ? ` It finally got a score in ${scored.y} (${sc(scored.cs)}). Across all those picks it has earned the league a net ${s1(net)} points.`
        : ` It still has no critic score.`;
      out.push({ text: `${gname(latest)} has been on a roster in ${ys.length} different seasons (${list(ys.map(String))}): ${parts.join(' and ')}.${end}${ipYears(ys)}`, gameKey: latest.g, num: `${ys.length} different seasons` });
    }
    return out.length ? out : null;
  });

  // T8 one player on both sides of the same game: picked it one season, counter-picked it another
  F.push(() => {
    const out = [];
    for (const rows of by(P, titleKey).values()) {
      for (const [p, pr] of by(rows, (r) => r.player).entries()) {
        const cy = uniq(pr.filter((r) => r.cp).map((r) => r.y)).sort((a, b) => a - b);
        const sy = uniq(pr.filter((r) => !r.cp).map((r) => r.y)).sort((a, b) => a - b);
        if (!cy.length || !sy.length) continue;
        const latest = pr.sort((a, b) => b.y - a.y)[0];
        out.push({ text: `${p} has been on both sides of ${gname(latest)}. They picked it in ${list(sy.map(String))} and counter-picked it in ${list(cy.map(String))}${ipYears([...sy, ...cy])}.`, gameKey: latest.g, player: p, num: false });
      }
    }
    return out.length ? out : null;
  });

  // T9 publisher names that predicted a bad season, against the real finish
  F.push(() => {
    const GLOOM = /last place|disappoint|dying|sisyphean|doom|bankrupt|fail/i;
    const out = YEARS.flatMap((y) => Y(y).pubs.filter((q) => GLOOM.test(q.name)).map((q) => {
      const n = Y(y).pubs.length;
      const where = open(y) ? `is ${fmt.ord(q.rank)} of ${n} so far (${y} is still in progress)` : q.rank === 1 ? 'won the title' : q.rank === n ? `finished last, ${fmt.ord(q.rank)} of ${n}` : `finished ${fmt.ord(q.rank)} of ${n}`;
      return { text: `${q.player} named the publisher "${q.name.trim()}" in ${y} and ${where}.`, player: q.player, num: false };
    }));
    return out.length ? out : null;
  });

  // T10 the critic score seen most often (picked games, rounded to whole numbers as shown)
  F.push(() => {
    const games_ = byTitle(P.filter((r) => r.cs != null));
    const counts = [...by(games_, (r) => Math.round(r.cs)).entries()];
    const t = tops(counts, ([, a]) => a.length);
    if (t.length !== 1) return null;
    const [s, a] = t[0];
    return { text: `The critic score the league sees most often is ${s}. ${a.length} of the ${games_.length} picked games with a score landed on it, rounded to a whole number${ipAll()}.`, num: String(a.length) };
  });

  // T11 the kept game that came closest to exactly zero points
  F.push(() => {
    const t = tops(ACT.filter((r) => !r.cp && r.cs != null && r.pts !== 0), (r) => Math.abs(r.pts), 1);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `${gname(r)} scored ${n1(r.cs)} and ${r.pts < 0 ? 'cost' : 'earned'} ${r.player} just ${p2(Math.abs(r.pts))} points in ${r.y}, the closest any kept game has come to exactly zero${ip(r.y)}.`, gameKey: r.g, player: r.player, num: p2(Math.abs(r.pts)) };
  });

  // T12/T13 furthest above and below Fantasy Critic's projected points (projection as stored in the export)
  const projRows = ACT.filter((r) => !r.cp && r.cs != null && r.game && r.game.proj != null);
  F.push(() => {
    const t = tops(projRows, (r) => r.pts - r.game.proj);
    if (t.length !== 1) return null;
    const r = t[0];
    return { text: `Fantasy Critic projected ${gname(r)} to earn ${n1(r.game.proj)} points. It earned ${n1(r.pts)} for ${r.player} in ${r.y}, the furthest any kept game has beaten its projection${ip(r.y)}.`, gameKey: r.g, player: r.player, num: n1(r.pts) };
  });
  F.push(() => {
    const t = tops(projRows, (r) => r.pts - r.game.proj, 1);
    if (t.length !== 1 || t[0].pts >= t[0].game.proj) return null;
    const r = t[0];
    return { text: `Fantasy Critic projected ${gname(r)} to earn ${n1(r.game.proj)} points. It scored ${sc(r.cs)} and ${r.pts < 0 ? `cost ${r.player} ${n1(-r.pts)}` : `earned ${r.player} only ${n1(r.pts)}`} in ${r.y}, a miss of ${n1(r.game.proj - r.pts)} points, the biggest of any kept game${ip(r.y)}.`, gameKey: r.g, player: r.player, num: n1(r.game.proj - r.pts) };
  });

  // T14 counter picks, all together
  F.push(() => {
    const rows = ACT.filter((r) => r.cp);
    if (rows.length < 5) return null;
    const tot = sum(rows, (r) => r.pts);
    return { text: `Added together, the ${rows.length} counter picks kept to the end of a season have ${tot < 0 ? 'cost' : 'earned'} their pickers ${n1(Math.abs(tot))} points${ipAll()}.`, num: n1(Math.abs(tot)) };
  });

  // T15 money spent on games that did not come out that season (successful standard bids, finished seasons)
  F.push(() => {
    const rows = allBids.filter((b) => b.ok && !b.cp && FIN.includes(b.y)).map((b) => {
      const r = P.find((x) => x.y === b.y && x.g === b.g && x.player === b.pl && !x.cp);
      return r ? { b, r } : null;
    }).filter((x) => x && !relIn(x.r));
    if (!rows.length) return null;
    const spent = sum(rows, (x) => x.b.amt);
    const t = tops(rows, (x) => x.b.amt);
    const big = t.length === 1 ? ` The biggest was ${t[0].b.pl}'s $${t[0].b.amt} for ${gname(t[0].r)} in ${t[0].b.y}.` : '';
    return { text: `In finished seasons the league has spent $${spent} on ${pl(rows.length, 'winning bid')} for games that did not come out that season.${big}`, player: t.length === 1 ? t[0].b.pl : undefined, num: `$${spent}` };
  });

  // T16 busiest release days: three or more kept games out on the same date (one variant per date)
  F.push(() => {
    const days = [...by(relRows.filter((r) => !r.cp), (r) => r.rd.slice(0, 10)).entries()];
    const t = tops(days, ([, a]) => a.length);
    if (!t.length || t[0][1].length < 3) return null;
    return t.map(([d, a]) => ({ text: `On ${dm(d)} ${d.slice(0, 4)}, ${pl(a.length, 'kept game')} came out on the same day: ${list(a.map((r) => `${gname(r)} (${r.player})`))}${t.length > 1 ? `. That is the most on any one day${soFar()}, shared with ${pl(t.length - 1, 'other day')}` : `, the most on any one day${soFar()}`}${ipRows(a)}.`, num: pl(a.length, 'kept game') }));
  });

  // T17 how few games earned half of all points (kept standard games)
  F.push(() => {
    const rows = ACT.filter((r) => !r.cp).sort((a, b) => b.pts - a.pts);
    const tot = sum(rows, (r) => r.pts);
    if (rows.length < 20 || tot <= 0) return null;
    let acc = 0, k = 0;
    for (const r of rows) { acc += r.pts; k++; if (acc >= tot / 2) break; }
    return { text: `Half of all the points kept standard games have earned came from just ${k} of the ${rows.length} games${ipAll()}.`, num: String(k) };
  });

  // T18 draft slot surprises: champions from the last slot, and first pickers who finished last
  F.push(() => {
    const ev = [];
    for (const y of FIN) {
      const ps = pubs(y), n = ps.length;
      const c = ps[0];
      if (c.draftPos === n) ev.push({ y, p: c.player, s: `${c.player} won ${y} drafting ${fmt.ord(n)}, the last slot` });
      const f = ps.find((q) => q.draftPos === 1);
      if (f && f.rank === n) ev.push({ y, p: f.player, s: `${f.player} drafted first in ${y} and finished last` });
    }
    if (!ev.length) return null;
    return { text: ev.map((e) => e.s).join('. ') + '.', player: uniq(ev.map((e) => e.p)).length === 1 ? ev[0].p : undefined, num: false };
  });

  // ---- genres (our own labels in data/dnaLabels.json, not Fantasy Critic data) ----
  const LBL = labelFile.games || {};
  const genreOf = (r) => (r.game && LBL[r.game.id] && LBL[r.game.id].genre) || null;
  const gMany = (k) => (GENRES[k] ? GENRES[k][1] : k);
  const cap = (t) => t.replace(/^./, (c) => c.toUpperCase());
  // Standard picks, one per player, season and game (a game dropped and picked again counts once).
  const stdOnce = [...by(STD, (r) => `${r.player}|${r.y}|${titleKey(r)}`).values()].map((a) => a[0]);

  // GN1 each player's most-picked genre
  F.push(() => {
    const out = [];
    for (const p of PL) {
      const mine = stdOnce.filter((r) => r.player === p);
      const rows = mine.filter(genreOf);
      if (rows.length < 10) continue;
      const t = tops([...by(rows, genreOf).entries()], ([, a]) => a.length);
      const k = t[0][1].length, pct = Math.round((k / rows.length) * 100);
      const what = t.length > 1 ? `${list(t.map(([g]) => gMany(g)))}, ${k} games each` : `${gMany(t[0][0])}: ${k} of ${rows.length} games (${pct}%)`;
      const nl = mine.length - rows.length;
      const how = `The count includes drafted games, games won with bids and games later dropped. It leaves out counter picks${nl ? ` and ${nl === 1 ? 'the 1 game' : `the ${nl} games`} without a genre label` : ''}.`;
      out.push({ text: `By our own genre labels, ${p}'s most-picked genre${t.length > 1 ? 's are' : ' is'} ${what}${ipAll()}. ${how}`, player: p, num: t.length > 1 ? String(k) : pct + '%' });
    }
    return out.length ? out : null;
  });

  // GN2 each player's leading genre season by season (only when it changed at least once)
  F.push(() => {
    const out = [];
    for (const p of PL) {
      const seq = seasonsOf(p).map((y) => {
        const rows = stdOnce.filter((r) => r.player === p && r.y === y && genreOf(r));
        if (rows.length < 5) return null;
        const t = tops([...by(rows, genreOf).entries()], ([, a]) => a.length);
        return { y, label: t.length === 1 ? gMany(t[0][0]) : 'no single favourite' };
      }).filter(Boolean);
      if (seq.length < 3 || uniq(seq.map((s) => s.label)).length < 2) continue;
      // Merge runs of the same label: "JRPGs (2022 to 2025)".
      const runs = [];
      for (const s of seq) { const last = runs[runs.length - 1]; if (last && last.label === s.label && last.to === s.y - 1) last.to = s.y; else runs.push({ label: s.label, from: s.y, to: s.y }); }
      out.push({ text: `By our own genre labels, ${p}'s most-picked genre has changed from season to season: ${runs.map((x) => `${x.label} (${x.from === x.to ? x.from : `${x.from} to ${x.to}`})`).join(', then ')}${ipAll()}.`, player: p, num: false });
    }
    return out.length ? out : null;
  });

  // GN3 best and worst genre by points per kept, scored standard game (at least 8 games)
  F.push(() => {
    const rows = ACT.filter((r) => !r.cp && r.cs != null && genreOf(r));
    const g = [...by(rows, genreOf).entries()].filter(([, a]) => a.length >= 8).map(([k, a]) => ({ k, n: a.length, v: sum(a, (r) => r.pts) / a.length }));
    if (g.length < 3) return null;
    const hi = tops(g, (x) => x.v), lo = tops(g, (x) => x.v, 1);
    if (hi.length !== 1 || lo.length !== 1) return null;
    return { text: `By our own genre labels, ${gMany(hi[0].k)} have earned the most per scored kept game: ${n1(hi[0].v)} points on average over ${hi[0].n} games. ${cap(gMany(lo[0].k))} have earned the least: ${n1(lo[0].v)} over ${lo[0].n}${ipAll()}.`, num: n1(hi[0].v) };
  });

  // ---- behaviour from season to season ----
  // BH1 bid spending by season, per player (bid amounts on every row: kept, dropped and counter picks)
  F.push(() => {
    const out = [];
    for (const p of PL) {
      const ys = seasonsOf(p);
      if (ys.length < 3) continue;
      const sp = ys.map((y) => ({ y, v: sum(P.filter((r) => r.player === p && r.y === y), (r) => r.bid) }));
      let big = null;
      for (let i = 1; i < sp.length; i++) { const d = Math.abs(sp[i].v - sp[i - 1].v); if (!big || d > big.d) big = { d, a: sp[i - 1], b: sp[i] }; }
      if (!big || big.d < 30) continue;
      out.push({ text: `${p}'s spending on bids by season: ${sp.map((x) => `$${x.v} (${x.y})`).join(', ')}. The biggest change was from $${big.a.v} in ${big.a.y} to $${big.b.v} in ${big.b.y}${ipYears(ys)}.`, player: p, num: false });
    }
    return out.length ? out : null;
  });

  // BH2 the biggest one-season change in how many games a player dropped
  F.push(() => {
    const rows = [];
    for (const p of PL) {
      const d = seasonsOf(p).map((y) => ({ y, n: P.filter((r) => r.player === p && r.y === y && !r.active && !r.cp).length }));
      for (let i = 1; i < d.length; i++) rows.push({ p, a: d[i - 1], b: d[i], v: d[i].n - d[i - 1].n });
    }
    const t = tops(rows, (x) => Math.abs(x.v));
    if (t.length !== 1 || Math.abs(t[0].v) < 3) return null;
    const x = t[0];
    return { text: `${x.p} dropped ${pl(x.a.n, 'game')} in ${x.a.y} and ${x.b.n} in ${x.b.y}, the biggest change in drops from one season to the next${ip(x.b.y)}.`, player: x.p, num: false };
  });

  // ---- the calendar outside gaming ----
  // C1 drafts held on a fixed-date public holiday
  F.push(() => {
    const HOL = { '01-01': "New Year's Day", '01-06': 'Epiphany', '03-25': "Greece's Independence Day", '05-01': 'May Day', '08-15': 'the Assumption', '10-28': 'Ohi Day', '12-25': 'Christmas Day', '12-26': 'Boxing Day' };
    const all = YEARS.map((y) => ({ y, d: Y(y).draft && Y(y).draft.date })).filter((x) => x.d);
    const ds = all.filter((x) => HOL[x.d.slice(5, 10)]);
    if (!ds.length) return null;
    const t = tops([...by(ds, (x) => x.d.slice(5, 10)).entries()], ([, a]) => a.length);
    if (t.length !== 1) return null;
    const [md, a] = t[0];
    return { text: `${a.length === 1 ? 'One' : a.length} of the league's ${all.length} drafts ${a.length === 1 ? 'was' : 'were'} scheduled for ${dm(a[0].d)}, ${HOL[md]}: ${list(a.map((x) => String(x.y)))}.`, num: a.length === 1 ? 'One' : String(a.length) };
  });

  // C2 the leap-day release
  F.push(() => {
    const rows = P.filter((r) => r.rd && r.rd.slice(5, 10) === '02-29' && +r.rd.slice(0, 4) === r.y);
    if (!rows.length) return null;
    const games_ = [...by(rows, titleKey).values()];
    if (games_.length !== 1) return { text: `${games_.length} picked games have come out on 29 February: ${list(games_.map((a) => gname(a[0])))}.` };
    const a = games_[0], kept = a.find((r) => r.active && !r.cp && r.cs != null);
    const holders = uniq(a.map((r) => r.player));
    const tail = kept ? ` ${kept.player} kept it to the end of the season and earned ${n1(kept.pts)} points from a critic score of ${sc(kept.cs)}.` : '';
    return { text: `Only one picked game has come out on a leap day: ${gname(a[0])}, on 29 February ${a[0].rd.slice(0, 4)}. ${kept && holders.length === 1 ? '' : holders.length > 1 ? `${list(holders)} both had it that season.` : `${holders[0]} had it.`}${tail}`, gameKey: a[0].g, player: kept ? kept.player : holders[0], num: false };
  });

  // C3 full-moon releases (moon age from the mean synodic month; "full" = within one day of mid-cycle)
  F.push(() => {
    const SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
    const age = (iso) => { const d = Date.parse(iso.slice(0, 10) + 'T12:00:00Z') / 864e5; return (((d - NEW0) % SYN) + SYN) % SYN; };
    const rows = relRows.filter((r) => !r.cp);
    const full = rows.filter((r) => Math.abs(age(r.rd) - SYN / 2) <= 1);
    if (full.length < 5) return null;
    const a = sum(full, (r) => r.pts) / full.length, all = sum(rows, (r) => r.pts) / rows.length;
    const best = tops(full, (r) => r.pts);
    const b = best.length === 1 ? ` The best of them was ${gname(best[0])} (${best[0].player}, ${best[0].y}).` : '';
    return { text: `${full.length} kept games came out within a day of a full moon. They averaged ${n1(a)} points, against ${n1(all)} for every kept game that came out in its season.${b}${ipRows(rows)}`, gameKey: best.length === 1 ? best[0].g : undefined, num: String(full.length) };
  });

  // C4 star sign of the release date: best and worst by points per kept game (signs with at least 10 games)
  F.push(() => {
    const Z = [['Capricorn', 1, 19], ['Aquarius', 2, 18], ['Pisces', 3, 20], ['Aries', 4, 19], ['Taurus', 5, 20], ['Gemini', 6, 20], ['Cancer', 7, 22], ['Leo', 8, 22], ['Virgo', 9, 22], ['Libra', 10, 22], ['Scorpio', 11, 21], ['Sagittarius', 12, 21], ['Capricorn', 12, 31]];
    const sign = (iso) => { const m = +iso.slice(5, 7), d = +iso.slice(8, 10); return Z.find(([, mm, dd]) => m < mm || (m === mm && d <= dd))[0]; };
    const rows = relRows.filter((r) => !r.cp);
    const g = [...by(rows, (r) => sign(r.rd)).entries()].filter(([, a]) => a.length >= 10).map(([k, a]) => ({ k, n: a.length, v: sum(a, (r) => r.pts) / a.length }));
    if (g.length < 4) return null;
    const hi = tops(g, (x) => x.v), lo = tops(g, (x) => x.v, 1);
    if (hi.length !== 1 || lo.length !== 1) return null;
    return { text: `Among star signs with at least 10 games, by release date, ${hi[0].k} games have earned the most: ${n1(hi[0].v)} points per kept game over ${hi[0].n} games. ${lo[0].k} games have earned the least: ${n1(lo[0].v)} over ${lo[0].n}${ipRows(rows)}.`, num: n1(hi[0].v) };
  });

  return F;
}

/** Character ranges to highlight in a fact: the first player or game name it mentions, and the first number that is not a year. */
export function highlights(f) {
  const t = f.text, out = [];
  const names = [f.player, f.gameKey && game(f.gameKey) ? game(f.gameKey).n.trim() : null].filter(Boolean)
    .map((n) => ({ n, i: t.indexOf(n) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i);
  if (names.length) out.push([names[0].i, names[0].i + names[0].n.length]);
  if (f.num === false) return out;
  // Spans of every player name in the text, so a number inside a name (pepe90gr) is never highlighted.
  const inName = [];
  for (const p of PLAYERS) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + p.length)) inName.push([i, i + p.length]);
  if (f.num) { const i = t.indexOf(f.num); if (i >= 0 && !out.some(([a, b]) => i < b && i + f.num.length > a)) return [...out, [i, i + f.num.length]].sort((x, y) => x[0] - y[0]); }
  for (const m of t.matchAll(/[+−-]?\$?\d+(?:,\d{3})*(?:\.\d+)?(?:%|st\b|nd\b|rd\b|th\b)?/g)) {
    const v = m[0];
    if (/^(19|20)\d\d$/.test(v)) continue;
    const s = m.index, e = s + v.length;
    if (out.some(([a, b]) => s < b && e > a) || inName.some(([a, b]) => s < b && e > a)) continue;
    out.push([s, e]);
    break;
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Append "(Y is still in progress)" when a fact's rows (f.ys) include an unfinished season and the text does not say so yet. */
function withQualifier(f) {
  f = { ...f, text: f.text.replace(/ {2,}/g, ' ') };
  const o = uniq((f.ys || []).filter(open));
  if (!o.length || /still in progress/.test(f.text)) return f;
  const q = ` (${list(o.map(String))} ${o.length === 1 ? 'is' : 'are'} still in progress)`;
  return { ...f, text: /\.$/.test(f.text) ? f.text.slice(0, -1) + q + '.' : f.text + q };
}

/** Run the pool. Each generator yields a list of variants (one fact, or one per player/pair/season). */
export function factGroups() {
  return factPool().map((f) => {
    let r;
    try { r = f(); } catch (e) { console.warn('[facts]', e); r = null; }
    return (Array.isArray(r) ? r : [r]).filter((x) => x && x.text).map(withQualifier);
  }).filter((g) => g.length);
}

// ---------- render ----------
export default function mount(root) {
  root.classList.add('facts');
  const groups = factGroups();
  if (!groups.length) return;

  // Shuffle the generators without repeats; within a generator, cycle its variants in a shuffled order too.
  const shuffled = (n) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const vq = groups.map((g) => shuffled(g.length));
  let order = [], pos = 0, tl, last = -1, current = null;
  const shuffle = () => {
    order = shuffled(groups.length);
    if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
    pos = 0;
  };
  // Remember shown facts in this browser, so a return visit starts with facts not seen yet.
  // Only when every fact has been seen does the memory reset.
  const KEY = 'lbl-facts-seen';
  const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
  const keys = groups.map((g) => g.map((f) => hash(f.text)));
  const valid = new Set(keys.flat());
  let seen;
  try { seen = new Set(JSON.parse(localStorage.getItem(KEY) || '[]').filter((k) => valid.has(k))); } catch { seen = new Set(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch { /* private mode: memory lasts for this visit only */ } };
  const fresh = (i) => keys[i].some((k) => !seen.has(k));
  const next = () => {
    if (!groups.some((_, i) => fresh(i))) {
      seen.clear();
      if (current) seen.add(hash(current.text));
      if (!groups.some((_, i) => fresh(i))) seen.clear();
    }
    let i;
    do {
      if (pos >= order.length) shuffle();
      i = order[pos++];
    } while (!fresh(i));
    last = i;
    // Within the generator, take the next variant not seen yet, in a shuffled order.
    if (!vq[i].some((v) => !seen.has(keys[i][v]))) vq[i] = shuffled(groups[i].length);
    while (seen.has(keys[i][vq[i][0]])) vq[i].push(vq[i].shift());
    const v = vq[i].shift();
    seen.add(keys[i][v]);
    save();
    return groups[i][v];
  };
  shuffle();

  const btn = h('button', { type: 'button', class: 'facts-btn', html: `${icon.dice}<span>Another one</span>` });
  const media = h('div', { class: 'facts-media', 'aria-hidden': 'true' });
  const text = h('p', { class: 'facts-text', 'aria-live': 'polite' });
  root.append(h('div', { class: 'panel facts-panel' }, [
    h('div', { class: 'panel-head facts-head' }, [h('h3', { class: 'facts-title' }, 'Tell me something'), btn]),
    h('div', { class: 'facts-body' }, [media, h('div', { class: 'facts-main' }, [text])]),
  ]));

  function show(f, animate) {
    current = f;
    if (tl) tl.progress(1).kill();
    media.innerHTML = f.gameKey && game(f.gameKey) ? `<div class="facts-cov">${coverHtml(f.gameKey, 160)}</div>`
      : f.player ? `<i class="facts-sq" style="--c:${color(f.player)}"></i>` : '';
    media.classList.toggle('is-empty', !media.innerHTML);
    text.textContent = '';
    const ranges = highlights(f);
    const words = [...f.text.matchAll(/\S+/g)];
    words.forEach((m, k) => {
      const s0 = m.index, e0 = s0 + m[0].length;
      // Wrap the part of this word that falls inside a highlighted range in <b>; escape everything.
      let html = '', at = s0;
      for (const [a, b] of ranges) {
        const s = Math.max(a, s0), e = Math.min(b, e0);
        if (s >= e || s < at) continue;
        html += esc(f.text.slice(at, s)) + '<b>' + esc(f.text.slice(s, e)) + '</b>';
        at = e;
      }
      html += esc(f.text.slice(at, e0));
      text.append(h('span', { class: 'facts-w' }, h('span', { html })));
      if (k < words.length - 1) text.append(' ');
    });
    if (!animate || reducedMotion()) return;
    const inner = text.querySelectorAll('.facts-w > span');
    const each = Math.min(0.022, 0.28 / Math.max(1, inner.length));
    tl = gsap.timeline();
    tl.fromTo(inner, { yPercent: 105 }, { yPercent: 0, duration: 0.3, ease: 'expo.out', stagger: each, clearProps: 'transform' }, 0);
    if (media.firstElementChild) tl.fromTo(media.firstElementChild, { scale: 0.7, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.28, ease: 'expo.out', clearProps: 'transform' }, 0.04);
  }

  btn.addEventListener('click', () => show(next(), true));
  show(next(), false);
  // The first reveal replays the same fact when the panel comes into view.
  if (!reducedMotion()) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      show(current, true);
    }, { rootMargin: '0px 0px -20% 0px' });
    io.observe(text);
  }
}
