import '../../styles/sections/sagas.css';
import gsap from 'gsap';
import { YEARS, PLAYERS, allPicks, game, color, fmt, h, pname, esc, coverHtml, bindTip, gameTip, reducedMotion, findings } from '../core.js';

// ---------- data ----------
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Unique 3-letter short names. Players whose first three letters clash get first two letters + the first letter where they differ. */
function initials() {
  const out = {};
  for (const p of PLAYERS) {
    const a = p.slice(0, 3);
    const clash = PLAYERS.filter((o) => o !== p && o.slice(0, 3).toLowerCase() === a.toLowerCase());
    if (!clash.length) { out[p] = a; continue; }
    let k = 2;
    while (k < p.length && clash.some((o) => (o[k] || '').toLowerCase() === p[k].toLowerCase())) k++;
    out[p] = p.slice(0, 2) + (p[k] || p[2] || '');
  }
  return out;
}

/** Same scoring rule the league uses: critic − 70, plus an extra point per point above 90. Counter picks invert it. */
const approxPts = (cs, cp) => { const v = cs - 70 + Math.max(0, cs - 90); return cp ? -v : v; };

function buildSagas() {
  const groups = new Map();
  for (const r of allPicks()) {
    const key = r.game && r.game.id ? r.game.id : 'n:' + norm(r.n);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const list = [];
  for (const rows of groups.values()) {
    const seasons = [...new Set(rows.map((r) => r.y))].sort();
    if (seasons.length < 3) continue;
    rows.sort((a, b) => a.y - b.y || a.cp - b.cp || (a.ts || '').localeCompare(b.ts || ''));
    const last = rows[rows.length - 1];
    const name = ((last.game && last.game.n) || last.n || '').trim();
    list.push({ name, key: last.g, rows, seasons, players: [...new Set(rows.map((r) => r.player))] });
  }
  return list.sort((a, b) => b.seasons.length - a.seasons.length || b.rows.length - a.rows.length || a.name.localeCompare(b.name));
}

const fig = (v) => `<span class="fig">${esc(v)}</span>`;
const b = (v) => `<b>${esc(v)}</b>`;

/** One short sentence per finding about the top saga; the most surprising one first. */
function sagaFindings(s) {
  const cps = s.rows.filter((r) => r.cp).length;
  const paid = s.rows.filter((r) => r.cs != null && r.active);
  const items = [];
  if (paid.length) {
    const y = Math.min(...paid.map((r) => r.y));
    const skipped = s.seasons.filter((x) => x < y).length;
    const cs0 = paid.find((r) => r.y === y).cs;
    items.push(`${b(s.name)} sat on rosters for ${fig(skipped)} ${skipped === 1 ? 'season' : 'seasons'} before it finally scored ${fig(fmt.score(cs0))} in ${esc(y)}.`);
  } else items.push(`${b(s.name)} has been picked ${fig(s.rows.length)} times and has never scored a point.`);
  items.push(`It has been picked ${fig(s.rows.length)} times over ${fig(s.seasons.length)} seasons.`);
  items.push(`${fig(s.players.length)} different players have held it.`);
  if (cps) items.push(`${fig(cps)} of those picks were counter picks.`);
  if (paid.length) {
    const y = Math.min(...paid.map((r) => r.y));
    const inY = paid.filter((r) => r.y === y);
    for (const r of inY) items.push(`It was worth ${fig(fmt.signed(r.pts))} points to ${b(r.player)}${r.cp ? ', who held it as a counter pick' : ''}.`);
  } else {
    const g = game(s.key);
    if (g && g.cs != null) items.push(`It got a critic score of ${fig(fmt.score(g.cs))}, but nobody held it when it scored.`);
  }
  return items;
}

// ---------- render ----------
export default function mount(root) {
  root.classList.add('sagas');
  const sagas = buildSagas();
  const ini = initials();

  if (sagas.length) root.append(findings(sagaFindings(sagas[0])));
  const panel = h('div', { class: 'panel sagas-panel' });
  panel.append(h('div', { class: 'panel-head' }, [h('span', {}, 'Picked in three or more seasons'), h('span', { class: 'sagas-count' }, `${sagas.length} games`)]));
  const body = h('div', { class: 'panel-body flush' });
  panel.append(body);
  root.append(panel);

  if (!sagas.length) {
    body.append(h('p', { class: 'sagas-empty' }, 'No game has been picked in three or more seasons yet.'));
  } else {
    const grid = h('div', { class: 'sagas-grid', style: { '--cols': YEARS.length }, role: 'group', 'aria-label': 'Games picked in three or more seasons, with who held them each season' });
    const headRow = h('div', { class: 'sagas-row sagas-headrow' }, [
      h('div', { class: 'sagas-hcell sagas-hgame' }, 'Game'),
      ...YEARS.map((y) => h('div', { class: 'sagas-hcell' }, String(y))),
    ]);
    grid.append(headRow);
    sagas.forEach((s, i) => grid.append(strip(s, i)));
    body.append(grid);
    body.append(h('ul', { class: 'legend sagas-legend' }, [
      h('li', {}, [h('span', { class: 'badge cpk' }, 'CPK'), ' counter pick']),
      h('li', {}, [h('span', { class: 'sagas-drop' }, 'dropped'), ' released from the roster that season']),
      h('li', {}, [h('b', { class: 'sagas-ptsdemo' }, '+pts'), ' fantasy points when it scored']),
    ]));
  }

  root.append(gotAway());

  // ----- motion: chips pass from one season to the next like a baton -----
  if (!sagas.length || reducedMotion()) return;
  const strips = [...root.querySelectorAll('.sagas-strip')];
  // Chips render in their final place; playStrip() moves them to the start state only when the strip is in view.
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      playStrip(e.target.closest('.sagas-strip'));
    }
  }, { rootMargin: '0px 0px -10% 0px' });
  // Observe a real box inside each strip: on desktop the strip itself is `display: contents`,
  // which has no box, so an observer on it would never fire and the chips would stay hidden.
  strips.forEach((st) => io.observe(st.querySelector('.sagas-game') || st));

  function strip(s, i) {
    const g = game(s.key);
    const paid = s.rows.find((r) => r.cs != null && r.active);
    const meta = `${s.rows.length} picks, ${s.seasons.length} seasons` + (paid ? `, scored ${fmt.score(paid.cs)} in ${paid.y}` : g && g.cs != null ? `, scored ${fmt.score(g.cs)}` : ', never scored');
    const row = h('div', { class: 'sagas-row sagas-strip', style: { '--i': i } });
    const gc = h('div', { class: 'sagas-game' }, [
      h('div', { class: 'sagas-cov', html: coverHtml(s.key, 128).replace('loading="lazy"', 'loading="eager"') }),
      h('div', { class: 'sagas-gtext' }, [h('div', { class: 'sagas-gname' }, s.name), h('div', { class: 'sagas-gmeta' }, meta)]),
    ]);
    row.append(gc);
    for (const y of YEARS) {
      const rows = s.rows.filter((r) => r.y === y);
      if (!rows.length) { row.append(h('div', { class: 'sagas-cell is-empty', 'aria-label': `${y}: not picked` }, h('span', { class: 'sagas-yr' }, String(y)))); continue; }
      const label = `${y}: ` + rows.map((r) => `${r.player}${r.cp ? ' (counter pick)' : ''}${r.active ? '' : ' (dropped)'}${r.cs != null ? `, ${fmt.signed(r.pts)} points` : ''}`).join('; ');
      const cell = h('button', { type: 'button', class: 'sagas-cell', 'aria-label': label }, h('span', { class: 'sagas-yr' }, String(y)));
      for (const r of rows) cell.append(chip(r));
      bindTip(cell, () => gameTip(s.key, rows.flatMap((r) => [
        [String(y), pname(r.player) + (r.cp ? ' <span class="badge cpk">CPK</span>' : '')],
        // r.rel means "released as of today"; whether it came out that season is decided by the release date.
        ['Status', r.active ? (r.cs != null ? 'Scored' : r.rd && +r.rd.slice(0, 4) <= r.y ? 'Released, no score' : 'Did not release that season') : `Dropped ${fmt.dayMonth(r.rm)}`],
        r.cs != null ? ['Critic score', fmt.score(r.cs)] : null,
        r.cs != null ? ['Points', fmt.signed(r.pts)] : null,
        r.bid != null ? ['Bid', fmt.money(r.bid)] : r.pick != null ? ['Draft pick', '#' + r.pick] : null,
      ]), s.name));
      row.append(cell);
    }
    return row;
  }

  function chip(r) {
    const c = h('span', { class: 'sagas-chip' + (r.active ? '' : ' is-dropped') });
    c.append(h('span', { class: 'sagas-who' }, [h('i', { class: 'pdot', style: { '--c': color(r.player) } }), h('span', { class: 'sagas-full' }, r.player), h('span', { class: 'sagas-ini', 'aria-hidden': 'true' }, ini[r.player] || r.player.slice(0, 3))]));
    const marks = h('span', { class: 'sagas-marks' });
    if (r.cp) marks.append(h('span', { class: 'badge cpk' }, 'CPK'));
    if (!r.active) marks.append(h('span', { class: 'sagas-drop' }, 'dropped'));
    if (r.cs != null && r.active) marks.append(h('b', { class: 'sagas-pts ' + (r.pts > 0 ? 'pos' : r.pts < 0 ? 'neg' : '') }, fmt.signed(r.pts)));
    if (marks.childNodes.length) c.append(marks);
    return c;
  }

  function playStrip(st) {
    const tl = gsap.timeline();
    let prev = st.querySelector('.sagas-game');
    st.querySelectorAll('.sagas-cell').forEach((cell) => {
      const chips = cell.querySelectorAll('.sagas-chip');
      if (!chips.length) return;
      const a = prev.getBoundingClientRect(), b = cell.getBoundingClientRect();
      const first = prev.classList.contains('sagas-game');
      tl.fromTo(chips,
        { x: first ? -24 : a.left - b.left, y: first ? 0 : a.top - b.top, autoAlpha: first ? 0 : 0.35 },
        { x: 0, y: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out', stagger: 0.06, clearProps: 'transform' },
        tl.duration() ? '>-0.22' : 0);
      prev = cell;
    });
  }
}

function gotAway() {
  const rows = allPicks()
    .filter((r) => !r.active && r.game && r.game.cs != null)
    .map((r) => ({ ...r, approx: approxPts(r.game.cs, r.cp) }))
    .sort((a, b) => b.approx - a.approx);
  const wrap = h('div', { class: 'sagas-away' });
  const panel = h('div', { class: 'panel' });
  panel.append(h('div', { class: 'panel-head' }, 'The ones that got away'));
  if (!rows.length) {
    panel.append(h('div', { class: 'panel-body' }, h('p', { class: 'muted' }, 'No dropped game has gone on to get a critic score.')));
    wrap.append(panel);
    return wrap;
  }
  const best = rows[0];
  const items = [
    `${b(best.player)} dropped ${b((best.game.n || best.n).trim())} in ${esc(best.y)}, and it went on to score ${fig(fmt.score(best.game.cs))}.`,
    `Kept, it would have been worth about ${fig(fmt.signed(best.approx))} points.`,
    `${fig(rows.length)} dropped ${rows.length === 1 ? 'game' : 'games'} later got a critic score.`,
  ];
  const worst = rows[rows.length - 1];
  if (rows.length > 1 && worst.approx < 0) items.push(`${b(worst.player)} was right to drop ${b((worst.game.n || worst.n).trim())}: it scored ${fig(fmt.score(worst.game.cs))}.`);
  wrap.append(findings(items));
  const tbl = h('table', { class: 'fc-table sagas-awaytbl' }, [
    h('thead', {}, h('tr', {}, [
      h('th', {}, 'Season'), h('th', {}, 'Player'), h('th', {}, 'Game'),
      h('th', { class: 'n sagas-awaypts' }, 'Points (approx.)'),
    ])),
    h('tbody', {}, rows.map((r) => h('tr', {}, [
      h('td', { class: 'num' }, String(r.y)),
      h('td', { class: 'sagas-awaypl', html: pname(r.player) }),
      h('td', { html: `<span class="sagas-awayg">${esc((r.game.n || r.n).trim())}</span>${r.cp ? ' <span class="badge cpk">CPK</span>' : ''} <span class="muted">(${fmt.score(r.game.cs)})</span>` +
        `<span class="sagas-note">Dropped ${esc(fmt.date(r.rm))}${r.rmn ? '. ' + esc(r.rmn) : ''}</span>` }),
      h('td', { class: 'n num' }, h('b', { class: r.approx > 0 ? 'pos' : r.approx < 0 ? 'neg' : '' }, fmt.signed(r.approx))),
    ]))),
  ]);
  panel.append(tbl);
  panel.append(h('div', { class: 'panel-body' }, h('p', { class: 'note' }, 'Approx.: critic score minus 70, plus one extra point per point above 90, as if the game had stayed on the roster.')));
  wrap.append(panel);
  return wrap;
}
