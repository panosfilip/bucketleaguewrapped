import '../../styles/sections/draft.css';
import gsap from 'gsap';
import { YEARS, Y, pubs, season, color, fmt, esc, h, clamp, reducedMotion, pname, coverHtml, findings } from '../core.js';

// Draft board: rounds x players, every cell coloured by the points the pick returned.
const NEUTRAL = [0x3a, 0x3a, 0x3a], GOOD = [0x45, 0x62, 0x1d], BAD = [0xaa, 0x1e, 0x1e];
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;

/** Three-letter codes that stay unique (Tsukuyomi / Tsuyomaru -> Tsk / Tsy). */
export function codes(names) {
  const first = names.map((n) => n.slice(0, 3));
  const out = {};
  names.forEach((n, i) => {
    if (first.filter((c) => c.toLowerCase() === first[i].toLowerCase()).length === 1) { out[n] = first[i]; return; }
    const others = new Set(names.filter((o) => o !== n).map((o) => out[o] || o.slice(0, 3)).map((c) => c.toLowerCase()));
    others.add(first[i].toLowerCase());
    for (let a = 1; a < n.length && !out[n]; a++) for (let b = a + 1; b < n.length; b++) {
      const c = n[0] + n[a] + n[b];
      if (!others.has(c.toLowerCase())) { out[n] = c; break; }
    }
    out[n] = out[n] || first[i];
  });
  return out;
}

/** Draft rows of a season in true order: standard picks by pick number, then counter picks by pick number. */
export function draftOf(year) {
  const ps = [...Y(year).pubs].sort((a, b) => (a.draftPos ?? 99) - (b.draftPos ?? 99));
  const rows = [];
  for (const p of ps) {
    p.games.forEach((r) => r.pick != null && rows.push({ ...r, player: p.player, dp: p.draftPos, dropped: false }));
    p.former.forEach((r) => r.pick != null && rows.push({ ...r, player: p.player, dp: p.draftPos, dropped: true }));
  }
  rows.sort((a, b) => (a.cp - b.cp) || (a.pick - b.pick) || (a.dp - b.dp));
  const n = {};
  for (const r of rows) {
    const k = r.player + (r.cp ? ':cp' : '');
    r.round = n[k] = (n[k] || 0) + 1;
  }
  rows.forEach((r, i) => (r.order = i));
  return { ps, rows };
}

const ptsOf = (r) => (r.pts == null || (!r.rel && !r.pts) ? null : r.pts);

export default function mount(root) {
  const board = h('div', { class: 'draft-board' });
  const detail = h('div', { class: 'draft-detail', 'aria-live': 'polite' });
  let sentence = h('ul');
  const panel = h('div', { class: 'panel' }, [
    h('div', { class: 'panel-head' }, [h('span', { class: 'draft-title' }), h('span', { class: 'draft-key' }, [
      h('i', { style: { background: mix(NEUTRAL, BAD, 1) } }), 'lost points',
      h('i', { style: { background: mix(NEUTRAL, NEUTRAL, 0) } }), 'zero',
      h('i', { style: { background: mix(NEUTRAL, GOOD, 1) } }), 'won points',
      h('i', { class: 'draft-key-drop' }), 'dropped',
    ])]),
    h('div', { class: 'panel-body draft-body' }, [board, detail]),
  ]);
  const firsts = h('div', { class: 'draft-firsts' });
  root.classList.add('draft-root');
  root.append(sentence, panel, firsts);
  renderFirsts(firsts);

  let tl = null, played = false, io = null, selected = null, cells = [];

  function render(year) {
    if (tl) { tl.kill(); tl = null; }
    gsap.killTweensOf(board.querySelectorAll('*'));
    selected = null;
    const { ps, rows } = draftOf(year);
    panel.querySelector('.draft-title').textContent = `${year} draft`;
    const code = codes(ps.map((p) => p.player));
    const std = Math.max(0, ...rows.filter((r) => !r.cp).map((r) => r.round));
    const cpr = Math.max(0, ...rows.filter((r) => r.cp).map((r) => r.round));
    const S = Math.max(10, ...rows.map((r) => Math.abs(ptsOf(r) || 0)));
    const fill = (v) => (v == null || v === 0 ? mix(NEUTRAL, NEUTRAL, 0) : mix(NEUTRAL, v > 0 ? GOOD : BAD, Math.sqrt(clamp(Math.abs(v) / S, 0, 1))));

    board.style.setProperty('--n', ps.length);
    const kids = [h('div', { class: 'draft-corner' }, 'Rd')];
    ps.forEach((p) => kids.push(h('div', { class: 'draft-head', title: p.player }, [
      h('i', { class: 'pdot', style: { '--c': color(p.player) } }),
      h('span', { class: 'draft-full' }, p.player),
      h('span', { class: 'draft-code', 'aria-hidden': 'true' }, code[p.player]),
    ])));
    cells = [];
    const addRow = (round, cp) => {
      kids.push(h('div', { class: 'draft-rd' }, cp ? [h('span', { class: 'badge cpk' }, 'CPK'), h('span', { class: 'draft-rdn' }, String(round))] : String(round)));
      for (const p of ps) {
        const r = rows.find((x) => x.player === p.player && !!x.cp === cp && x.round === round);
        if (!r) { kids.push(h('div', { class: 'draft-empty' })); continue; }
        const v = r.dropped && ptsOf(r) == null ? 0 : ptsOf(r); // a dropped game scored nothing for its owner
        const label = `${p.player}, ${cp ? 'counter pick' : 'round'} ${round}: ${r.n}${r.dropped ? ' (dropped)' : ''}, ${v == null ? 'no points yet' : fmt.pts(v) + ' points'}`;
        const cell = h('button', { class: 'draft-cell' + (r.dropped ? ' dropped' : ''), type: 'button', 'aria-pressed': 'false', 'aria-label': label }, [
          h('span', { class: 'draft-fill', style: { background: fill(v) } }),
          h('span', { class: 'draft-name' }, r.n),
          h('span', { class: 'draft-pts' }, v == null ? '--' : fmt.pts(v)),
        ]);
        cell.addEventListener('click', () => select(cell, r, year));
        cell._row = r;
        cells.push(cell);
        kids.push(cell);
      }
    };
    for (let i = 1; i <= std; i++) addRow(i, false);
    for (let i = 1; i <= cpr; i++) addRow(i, true);
    board.replaceChildren(...kids);
    if (!rows.length) board.replaceChildren(h('p', { class: 'muted' }, `No draft picks found for ${year}.`));
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', `${year} draft board, ${rows.length} picks`);
    detail.replaceChildren(h('p', { class: 'draft-hint' }, 'Tap a pick to see the game.'));
    const nf = findings(draftFindings(year, rows));
    sentence.replaceWith(nf);
    sentence = nf;

    cells.sort((a, b) => a._row.order - b._row.order);
    root.classList.toggle('cols', ps.length <= 7);
    // open the detail row on the season's best pick
    const top = cells.filter((c) => ptsOf(c._row) != null).sort((a, b) => ptsOf(b._row) - ptsOf(a._row))[0] || cells[0];
    if (top) select(top, top._row, year);
    if (reducedMotion()) { played = true; return; }
    // final state stays on screen until the animation really starts (play() applies the start state)
    if (!played || !inView()) arm(); else play();
  }

  const inView = () => { const r = board.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  function hide() {
    gsap.set(cells, { opacity: 0, rotationX: -90, transformPerspective: 500, transformOrigin: '50% 0%' });
    gsap.set(cells.map((c) => c.firstChild), { opacity: 0 });
  }
  function arm() {
    if (io) io.disconnect();
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); io = null; play(); } }, { threshold: 0.2 });
    io.observe(board);
  }
  function play() {
    played = true;
    hide();
    const step = 0.035;
    tl = gsap.timeline({ onInterrupt: finish });
    cells.forEach((c, i) => {
      tl.to(c, { opacity: 1, rotationX: 0, duration: 0.35, ease: 'power3.out' }, i * step)
        .to(c.firstChild, { opacity: 1, duration: 0.3, ease: 'power3.out' }, i * step + 0.22);
    });
    tl.add(finish);
  }
  function finish() {
    gsap.set(cells, { clearProps: 'opacity,transform' });
    gsap.set(cells.map((c) => c.firstChild), { clearProps: 'opacity' });
  }

  function select(cell, r, year) {
    if (selected) selected.setAttribute('aria-pressed', 'false');
    if (selected === cell) { selected = null; detail.replaceChildren(h('p', { class: 'draft-hint' }, 'Tap a pick to see the game.')); return; }
    selected = cell;
    cell.setAttribute('aria-pressed', 'true');
    const v = ptsOf(r);
    const dl = [
      ['Owner', pname(r.player)],
      ['Pick', r.cp ? `counter pick ${r.pick}` : `${fmt.ord(r.pick)} overall, round ${r.round}`],
      ['Critic score', r.cs == null ? 'not scored yet' : fmt.pts(r.cs)],
      ['Points', v == null ? '--' : fmt.signed(v)],
      r.dropped ? ['Dropped', r.rm ? `dropped on ${fmt.date(r.rm)}` : 'dropped'] : null,
    ].filter(Boolean).map(([k, val]) => `<dt>${esc(k)}</dt><dd>${val}</dd>`).join('');
    detail.innerHTML = `<div class="draft-dcov">${coverHtml(r.g, 108)}</div><div><div class="draft-dname">${esc(r.n)}${r.cp ? ' <span class="badge cpk">CPK</span>' : ''}</div><dl>${dl}</dl></div>`;
  }

  season.on(render);
}

/** Generated facts for one draft: best pick, worst pick, best round. One sentence each. */
export function draftFindings(year, rows) {
  const so = Y(year).finished ? '' : ' so far';
  const scored = rows.filter((r) => ptsOf(r) != null);
  const pickName = (r) => (r.cp ? `counter pick ${r.pick}` : `pick ${r.pick}`);
  const r1 = (v) => v; // ties are judged on exact values, so rounding cannot create a tie
  const and = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const out = [];
  const sup = (pick, label) => {
    if (!scored.length) return;
    const v = pick(...scored.map((r) => r1(ptsOf(r))));
    if (label === 'best' ? v <= 0 : v >= 0) return;
    const ties = scored.filter((r) => Math.abs(ptsOf(r) - v) < 1e-6);
    const games = and(ties.map((r) => `<b>${esc(r.n)}</b> (${pickName(r)}, <b>${esc(r.player)}</b>)`));
    out.push(ties.length === 1
      ? `${games} was the ${label} pick of the ${year} draft${so}: <span class="fig">${fmt.signed(v)}</span>.`
      : `${games} tie as the ${label} picks of the ${year} draft${so}: <span class="fig">${fmt.signed(v)}</span> each.`);
  };
  sup(Math.max, 'best');
  sup(Math.min, 'worst');
  const tot = new Map();
  for (const r of rows) {
    const k = (r.cp ? 'c' : 's') + r.round;
    const t = tot.get(k) || { cp: r.cp, round: r.round, pts: 0, n: 0 };
    t.pts += ptsOf(r) || 0; t.n++;
    tot.set(k, t);
  }
  const totals = [...tot.values()];
  const top = totals.length ? Math.max(...totals.map((t) => r1(t.pts))) : 0;
  if (!totals.length || top <= 0) out.push(`No draft round has returned points${so} in ${year}.`);
  else {
    const multiCp = rows.some((r) => r.cp && r.round > 1);
    const nm = (t) => (t.cp ? (multiCp ? `counter-pick round ${t.round}` : 'the counter-pick round') : `round ${t.round}`);
    const ties = totals.filter((t) => Math.abs(t.pts - top) < 1e-6);
    const cap = (x) => x[0].toUpperCase() + x.slice(1);
    out.push(ties.length === 1
      ? `<b>${cap(nm(ties[0]))}</b> returned the most points${so}: <span class="fig">${fmt.pts(top)}</span> from ${ties[0].n} picks.`
      : `${cap(and(ties.map((t) => `<b>${nm(t)}</b>`)))} tie for the most points${so}: <span class="fig">${fmt.pts(top)}</span> each.`);
  }
  if (!Y(year).finished) out.push(`The ${year} season is still in progress, so these numbers will change.`);
  return out;
}

function renderFirsts(box) {
  const trs = [...YEARS].reverse().map((y) => {
    const p = Y(y).pubs.find((x) => x.draftPos === 1);
    if (!p) return null;
    const r = [...p.games, ...p.former].filter((x) => x.pick != null && !x.cp).sort((a, b) => a.pick - b.pick)[0];
    const v = r ? ptsOf(r) : null;
    const done = Y(y).finished;
    const n = pubs(y).length;
    return h('tr', {}, [
      h('td', {}, String(y)),
      h('td', {}, [h('span', { html: pname(p.player) }), h('span', { class: 'draft-fin' }, p.rank ? `${fmt.ord(p.rank)} of ${n}${done ? '' : ' so far'}` : '--')]),
      h('td', { class: 'draft-fg' }, r ? r.n : '--'),
      h('td', { class: 'n' }, v == null ? '--' : fmt.signed(v)),
    ]);
  }).filter(Boolean);
  box.replaceChildren(
    h('div', { class: 'panel' }, [
      h('div', { class: 'panel-head' }, 'First pick of each season'),
      h('div', { class: 'panel-body flush' }, h('table', { class: 'fc-table draft-ftable' }, [
        h('thead', {}, h('tr', {}, [h('th', {}, 'Year'), h('th', {}, 'Pick 1 / finish'), h('th', {}, 'Game'), h('th', { class: 'n' }, 'Pts')])),
        h('tbody', {}, trs),
      ])),
    ]),
  );
}
