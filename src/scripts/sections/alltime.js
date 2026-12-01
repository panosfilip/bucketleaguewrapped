import '../../styles/sections/alltime.css';
import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { D, YEARS, Y, h, esc, pname, fmt, icon, reducedMotion, findings } from '../core.js';

gsap.registerPlugin(Flip);

// Columns, most important first so a phone shows them without scrolling.
const COLS = [
  { k: 'titles', t: 'Titles', v: (p) => (p.yearsWon || []).length, dir: -1, bar: false },
  { k: 'total', t: 'Total points', v: (p) => p.totalFantasyPoints, f: (v) => fmt.pts(v, 1), dir: -1 },
  { k: 'finish', t: 'Avg finish', v: (p) => p.averageFinishRanking, f: (v) => fmt.pts(v, 1), dir: 1 },
  { k: 'avg', t: 'Avg points', v: (p) => p.averageFantasyPoints, f: (v) => fmt.pts(v, 1), dir: -1 },
  { k: 'seasons', t: 'Seasons', v: (p) => p.yearsPlayedIn, f: (v) => (v == null ? '--' : String(v)), dir: -1 },
  { k: 'critic', t: 'Avg critic', v: (p) => p.averageCriticScore, f: (v) => fmt.pts(v, 1), dir: -1 },
  { k: 'cpd', t: 'Times counter-picked', v: (p) => p.timesCounterPicked, f: (v) => (v == null ? '--' : String(v)), dir: -1 },
];

export default function mount(root) {
  root.classList.add('alltime');
  const rows = (D.allTime || []).filter((p) => p && p.playerName);
  if (!rows.length) return;

  const max = Object.fromEntries(COLS.map((c) => [c.k, Math.max(0, ...rows.map((p) => +c.v(p) || 0))]));
  let sortKey = 'total', sortDir = -1;

  const ths = COLS.map((c) => {
    const b = h('button', { type: 'button', class: 'alltime-sort' }, [h('span', {}, c.t), h('i', { class: 'alltime-arrow', 'aria-hidden': 'true' })]);
    const th = h('th', { class: 'n', scope: 'col' }, b);
    b.addEventListener('click', () => {
      if (sortKey === c.k) sortDir = -sortDir; else { sortKey = c.k; sortDir = c.dir; }
      sort(true);
    });
    return { c, th };
  });
  const playerTh = h('th', { scope: 'col', class: 'alltime-pcol' }, 'Player');
  const tbody = h('tbody');
  const trs = rows.map((p) => {
    const tr = h('tr', { 'data-player': p.playerName });
    tr.append(h('th', { scope: 'row', class: 'alltime-pcol', html: pname(p.playerName) }));
    for (const c of COLS) {
      const v = c.v(p);
      if (c.k === 'titles') {
        const yrs = p.yearsWon || [];
        tr.append(h('td', { class: 'alltime-titles' }, yrs.length
          ? h('span', { class: 'alltime-crowns', 'aria-label': `${yrs.length} ${yrs.length === 1 ? 'title' : 'titles'}: ${yrs.join(', ')}` }, yrs.map((y) => h('span', { class: 'alltime-crown', html: `${icon.crown}<span>${y}</span>` })))
          : h('span', { class: 'alltime-none' }, '--')));
        continue;
      }
      const w = v == null || !max[c.k] ? 0 : Math.max(0, v) / max[c.k];
      tr.append(h('td', { class: 'n alltime-v' }, [h('span', { class: 'alltime-bar', style: { '--w': w.toFixed(4) }, 'aria-hidden': 'true' }), h('span', { class: 'alltime-num' }, c.f(v))]));
    }
    tbody.append(tr);
    return { p, tr };
  });

  const table = h('table', { class: 'fc-table alltime-table' }, [h('thead', {}, h('tr', {}, [playerTh, ...ths.map((x) => x.th)])), tbody]);

  // Fantasy Critic's all-time stats skip the season in progress; say so when the data shows it.
  const finished = YEARS.filter((y) => Y(y).finished);
  const coversFinished = rows.every((p) => p.yearsPlayedIn === finished.filter((y) => Y(y).pubs.some((q) => q.player === p.playerName)).length);
  const open = YEARS.filter((y) => !Y(y).finished);
  const note = coversFinished && open.length
    ? `Finished seasons only (${finished[0]}–${finished[finished.length - 1]}); Fantasy Critic adds ${open.join(', ')} when ${open.length === 1 ? 'it ends' : 'they end'}.`
    : null;

  // Leaders, one finding each. The first is the most titles, the headline of any all-time table.
  const lead = (f, dir = -1) => [...rows].filter((p) => f(p) != null).sort((a, b) => (f(a) - f(b)) * dir)[0];
  const B = (s) => `<b>${esc(s)}</b>`, F = (s) => `<span class="fig">${esc(s)}</span>`;
  const items = [];
  const t = lead((p) => (p.yearsWon || []).length);
  if (t && t.yearsWon.length) items.push(`${B(t.playerName)} has won the most titles: ${F(t.yearsWon.length)}.`);
  const tp = lead((p) => p.totalFantasyPoints);
  if (tp) items.push(`${B(tp.playerName)} has scored the most points: ${F(fmt.pts(tp.totalFantasyPoints, 1))}.`);
  const af = lead((p) => p.averageFinishRanking, 1);
  if (af) items.push(`${B(af.playerName)} has the best average finish: ${F(fmt.pts(af.averageFinishRanking, 1))}.`);
  const cs = lead((p) => p.averageCriticScore);
  if (cs) items.push(`${B(cs.playerName)} picks the best-reviewed games, averaging ${F(fmt.pts(cs.averageCriticScore, 1))}.`);
  const cp = lead((p) => p.timesCounterPicked);
  if (cp && cp.timesCounterPicked) items.push(`${B(cp.playerName)} has been counter-picked the most: ${F(cp.timesCounterPicked)} times.`);

  if (items.length) root.append(findings(items));
  root.append(h('div', { class: 'panel alltime-panel' }, [
    h('div', { class: 'panel-head' }, [h('span', {}, 'All-time table'), h('span', { class: 'alltime-sub' }, `${rows.length} players`)]),
    h('div', { class: 'table-scroll alltime-scroll' }, table),
    note ? h('div', { class: 'panel-body' }, h('p', { class: 'note alltime-note' }, note)) : null,
  ]));

  function sort(animate) {
    const col = COLS.find((c) => c.k === sortKey);
    const val = (x) => { const v = col.v(x.p); return v == null ? (sortDir < 0 ? -Infinity : Infinity) : v; };
    const sorted = [...trs].sort((a, b) => (val(a) - val(b)) * sortDir || (b.p.totalFantasyPoints || 0) - (a.p.totalFantasyPoints || 0));
    for (const { c, th } of ths) {
      if (c.k === sortKey) th.setAttribute('aria-sort', sortDir < 0 ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort');
    }
    const state = animate && !reducedMotion() ? Flip.getState(trs.map((x) => x.tr)) : null;
    sorted.forEach((x) => tbody.append(x.tr));
    table.querySelectorAll('td.alltime-v, td.alltime-titles').forEach((td) => td.classList.remove('is-sorted'));
    const idx = COLS.indexOf(col) + 2;
    table.querySelectorAll(`tbody td:nth-child(${idx})`).forEach((td) => td.classList.add('is-sorted'));
    if (state) Flip.from(state, { duration: 0.55, ease: 'power3.out', stagger: 0.02 });
  }
  sort(false);

  // ----- motion: the bars grow column by column, so the table turns into a chart -----
  if (reducedMotion()) return;
  const bars = [...table.querySelectorAll('.alltime-bar')];
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    gsap.fromTo(bars, { scaleX: 0 }, {
      scaleX: 1, duration: 0.7, ease: 'expo.out', clearProps: 'transform',
      stagger: (i, el) => (el.parentElement.cellIndex - 1) * 0.14 + el.closest('tr').rowIndex * 0.03,
    });
  }, { rootMargin: '0px 0px -20% 0px' });
  io.observe(table);
}
