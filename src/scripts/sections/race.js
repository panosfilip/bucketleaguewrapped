import '../../styles/sections/race.css';
import gsap from 'gsap';
import { Y, PLAYERS, pubs, timeline, color, coverHtml, coverUrl, game, fmt, esc, h, icon, reducedMotion, isPhone, season, findings } from '../core.js';

// Season standings that replay themselves: the table is the chart.
const PLAY_MS = 38000; // whole replay, 1 Jan to the end of the season
const STACK = 3; // covers kept at the end of each bar

const DAY = 86400000;
const isoOfDay = (year, day) => new Date(Date.UTC(year, 0, 1) + day * DAY).toISOString().slice(0, 10);
const lastDay = (year) => ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 365 : 364);
const rowSum = (p) => p.games.reduce((s, r) => s + (r.pts || 0), 0);
function niceStep(range) {
  const raw = range / 4 || 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

function model(year) {
  const P = pubs(year);
  const ev = timeline(year);
  const fin = !!Y(year).finished;
  const lastEv = ev.length ? ev[ev.length - 1].day : 0;
  const end = Math.max(fin ? lastDay(year) : 0, lastEv);
  const players = P.map((p) => p.player);
  // prefix[i] = every player's total after the first i events
  const prefix = [Object.fromEntries(players.map((p) => [p, 0]))];
  ev.forEach((e, i) => {
    const o = { ...prefix[i] };
    o[e.player] = (o[e.player] || 0) + e.pts;
    prefix.push(o);
  });
  const vals = [0, ...prefix.flatMap((o) => Object.values(o)), ...P.map((p) => p.pts || 0)];
  const lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1) hi = lo + 1;
  return { year, P, ev, fin, end, players, prefix, lo, hi };
}

export default function mount(root) {
  root.classList.add('race');

  // ---------- frame ----------
  const title = h('span', { class: 'race-title' });
  const playBtn = h('button', { type: 'button', class: 'race-btn' });
  const restartBtn = h('button', { type: 'button', class: 'race-btn', 'aria-label': 'Restart the replay' });
  restartBtn.innerHTML = `${icon.restart}<span>Restart</span>`;
  const range = h('input', { type: 'range', class: 'race-range', min: 0, max: 364, step: 1, value: 0, 'aria-label': 'Replay date' });
  const dateOut = h('output', { class: 'race-date' });
  const head = h('div', { class: 'panel-head race-head' }, [
    title,
    h('div', { class: 'race-ctrl' }, [playBtn, restartBtn]),
    h('div', { class: 'race-scrub' }, [range, dateOut]),
  ]);
  const scaleCell = h('span', { class: 'race-scale', 'aria-hidden': 'true' });
  const hrow = h('div', { class: 'race-row race-hrow', role: 'row' }, [
    h('span', { class: 'race-pos', role: 'columnheader' }, '#'),
    h('span', { class: 'race-who', role: 'columnheader' }, 'Player'),
    scaleCell,
    h('span', { class: 'race-pts', role: 'columnheader' }, 'Pts'),
  ]);
  const body = h('div', { class: 'race-body', role: 'rowgroup' });
  const table = h('div', { class: 'race-table', role: 'table' }, [h('div', { role: 'rowgroup' }, hrow), body]);
  const ticker = h('p', { class: 'race-ticker', 'aria-live': 'polite' });
  const note = h('p', { class: 'note race-note' });
  let oddList = h('span', { hidden: true });
  root.append(h('div', { class: 'panel race-panel' }, [head, table, ticker]), note, oddList);

  // ---------- state ----------
  let S = null;
  let t = 0, idx = 0, final = true, playing = false;
  let raf = 0, last = 0, autoTimer = 0, preloaded = false;
  let usable = 200;
  const disp = new Map();
  const target = new Map();
  let rows = new Map();
  let tickerText = '';

  const sx = (v) => 3 + ((v - S.lo) / (S.hi - S.lo)) * usable;

  function buildRows() {
    body.replaceChildren();
    rows = new Map();
    for (const p of S.P) {
      const pos = h('span', { class: 'race-pos', role: 'cell' });
      const crown = h('span', { class: 'race-crown', hidden: true, html: `${icon.crown}<span class="sr-only">Champion</span>` });
      const who = h('span', { class: 'race-who', role: 'cell' }, [
        h('span', { class: 'race-name' }, [h('i', { class: 'pdot', style: { '--c': color(p.player) } }), h('span', { class: 'race-pl' }, p.player), crown]),
        h('span', { class: 'race-pub' }, p.name),
      ]);
      const bar = h('span', { class: 'race-bar', style: { background: color(p.player) } });
      const stack = h('span', { class: 'race-stack' });
      const track = h('span', { class: 'race-track', 'aria-hidden': 'true' }, [bar, stack]);
      const ptsEl = h('span', { class: 'race-pts', role: 'cell' });
      const row = h('div', { class: 'race-row', role: 'row', 'data-player': p.player }, [pos, who, track, ptsEl]);
      body.append(row);
      rows.set(p.player, { row, pos, crown, bar, stack, track, ptsEl, txt: '', posTxt: '' });
    }
  }

  function layout() {
    const first = rows.values().next().value;
    if (!first) return;
    const w = first.track.clientWidth;
    // Leave room at the right of the lane for the cover stack (3 covers, overlapped), so covers never leave the row.
    usable = Math.max(40, w - (isPhone() ? 64 : 58) - 6);
    const step = niceStep(S.hi - S.lo);
    const ticks = [];
    for (let v = Math.ceil(S.lo / step) * step; v <= S.hi + 1e-9; v += step) ticks.push(+v.toFixed(6));
    scaleCell.replaceChildren(
      ...ticks.map((v, i) => h('span', { class: 'race-tick' + (i === 0 && sx(v) < 16 ? ' is-first' : ''), 'aria-hidden': 'true', style: { left: sx(v) + 'px' } }, fmt.pts(v, 0))),
    );
    for (const r of rows.values()) {
      r.track.querySelectorAll('.race-gl').forEach((n) => n.remove());
      r.track.prepend(...ticks.map((v) => h('span', { class: 'race-gl' + (v === 0 ? ' race-zero' : ''), style: { left: sx(v) + 'px' } })));
    }
    paint(true);
  }

  function paint(force) {
    const z = sx(0);
    for (const [pl, r] of rows) {
      const v = disp.get(pl) ?? 0;
      const x = sx(v);
      r.bar.style.transform = `translateX(${Math.min(z, x).toFixed(1)}px)`;
      r.bar.style.width = Math.abs(x - z).toFixed(1) + 'px';
      r.stack.style.transform = `translate(${(Math.max(z, x) + 4).toFixed(1)}px, -50%)`;
      const txt = fmt.pts(v);
      if (force || txt !== r.txt) { r.ptsEl.textContent = txt; r.txt = txt; }
    }
  }

  function rankInfo() {
    if (final) return { order: S.P.map((p) => p.player), rank: Object.fromEntries(S.P.map((p) => [p.player, p.rank])) };
    const o = S.prefix[idx];
    const order = [...S.players].sort((a, b) => (o[b] - o[a]) || (PLAYERS.indexOf(a) - PLAYERS.indexOf(b)));
    const rank = {};
    for (const p of order) rank[p] = 1 + order.filter((q) => o[q] - o[p] > 0.005).length;
    return { order, rank };
  }

  /** Put the rows in the given order. Rows keep fixed lanes during the replay, so this only runs on rebuild. */
  function reorder(order) {
    const cur = [...body.children].map((n) => n.dataset.player).join('|');
    if (cur === order.join('|')) return;
    order.forEach((p) => body.append(rows.get(p).row));
  }

  function makeTicker() {
    if (final) {
      const top = S.P[0];
      if (!top) return '';
      if (S.fin) return `Final standings. ${top.player} won ${S.year} as ${top.name} with ${fmt.pts(top.pts, 2)} points.`;
      const le = S.ev[S.ev.length - 1];
      return `Season in progress. ${top.player} leads as ${top.name} with ${fmt.pts(top.pts, 2)} points` + (le ? `, counting releases up to ${fmt.date(le.date)}.` : '.');
    }
    if (!idx) return `${fmt.dayMonth(isoOfDay(S.year, 0))}: no game has scored yet.`;
    const e = S.ev[idx - 1];
    let same = 0;
    for (let i = idx - 2; i >= 0 && S.ev[i].day === e.day; i--) same++;
    return `${fmt.dayMonth(e.date)}: ${e.player} ${fmt.signed(e.pts)}, ${e.row.n}${e.row.cp ? ' (counter pick)' : ''}${same ? `, and ${same} more that day` : ''}`;
  }

  function showDate() {
    const d = Math.round(t);
    const iso = isoOfDay(S.year, d);
    range.value = String(d);
    const label = fmt.date(iso);
    if (dateOut.textContent !== label) dateOut.textContent = label;
    range.setAttribute('aria-valuetext', label);
  }

  function applyState(anim) {
    const o = final ? Object.fromEntries(S.P.map((p) => [p.player, p.pts || 0])) : S.prefix[idx];
    for (const p of S.players) target.set(p, o[p] || 0);
    const { rank } = rankInfo();
    for (const p of S.players) {
      const r = rows.get(p);
      const s = String(rank[p]);
      if (r.posTxt !== s) { r.pos.textContent = s; r.posTxt = s; }
      r.crown.hidden = !(final && S.fin && rank[p] === 1);
    }
    // Rows keep fixed lanes (the season's final order) for the whole replay. Only the bars, the points and the
    // position numbers change. Rows swapping lanes made the replay hard to watch.
    reorder(S.P.map((q) => q.player));
    const anyPts = S.players.some((q) => Math.abs(o[q] || 0) > 0.005);
    for (const q of S.players) rows.get(q).row.classList.toggle('is-lead', anyPts && rank[q] === 1);
    const tx = makeTicker();
    if (tx !== tickerText) { ticker.textContent = tx; tickerText = tx; }
    showDate();
    kick();
  }

  // ---------- covers ----------
  function coverEl(e) {
    const html = game(e.row.g) ? coverHtml(e.row.g, 60) : `<span class="cover-fallback">${esc(e.row.n)}</span>`;
    return h('span', { class: 'race-cov' + (e.row.cp ? ' is-cp' : ''), html });
  }
  function rebuildStacks() {
    for (const [pl, r] of rows) {
      gsap.killTweensOf(r.stack.children);
      const list = [];
      for (let i = idx - 1; i >= 0 && list.length < STACK; i--) if (S.ev[i].player === pl) list.push(S.ev[i]);
      r.stack.replaceChildren(...list.map(coverEl));
    }
  }
  function popCover(e) {
    const r = rows.get(e.player);
    if (!r) return;
    const el = coverEl(e);
    r.stack.prepend(el);
    while (r.stack.children.length > STACK) {
      const old = r.stack.lastElementChild;
      gsap.killTweensOf(old);
      old.remove();
    }
    if (!reducedMotion()) gsap.fromTo(el, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: 'power2.out' });
  }
  function preload() {
    if (preloaded) return;
    preloaded = true;
    const seen = new Set();
    for (const e of S.ev) {
      const u = coverUrl(e.row.g, 60);
      if (u && !seen.has(u)) { seen.add(u); const im = new Image(); im.decoding = 'async'; im.src = u; }
    }
  }

  // ---------- clock ----------
  function kick() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(64, Math.max(0, now - last));
    last = now;
    if (playing) {
      t = Math.min(S.end, t + (dt * Math.max(S.end, 1)) / PLAY_MS);
      let n = idx;
      while (n < S.ev.length && S.ev[n].day <= t) popCover(S.ev[n++]);
      if (n !== idx) { idx = n; applyState(true); }
      if (t >= S.end) { playing = false; final = true; idx = S.ev.length; applyState(true); setPlayLabel(); }
      showDate();
    }
    const k = reducedMotion() ? 1 : 1 - Math.exp(-dt / 380);
    let moving = false;
    for (const p of S.players) {
      const a = disp.get(p) ?? 0, b = target.get(p) ?? 0;
      const v = Math.abs(b - a) < 0.01 ? b : a + (b - a) * k;
      if (v !== b) moving = true;
      disp.set(p, v);
    }
    paint();
    if ((playing || moving) && !raf) raf = requestAnimationFrame(frame);
  }

  // ---------- controls ----------
  function setPlayLabel() {
    playBtn.innerHTML = playing ? `${icon.pause}<span>Pause</span>` : `${icon.play}<span>Play</span>`;
    playBtn.setAttribute('aria-label', playing ? 'Pause the replay' : 'Play the replay');
    ticker.setAttribute('aria-live', playing ? 'off' : 'polite');
  }
  function cancelAuto() { if (autoTimer) { clearTimeout(autoTimer); autoTimer = 0; } }
  function resetToStart() {
    t = 0; idx = 0; final = false;
    rebuildStacks();
    applyState(true);
  }
  function play() {
    if (!S.ev.length) return;
    cancelAuto();
    if (final || t >= S.end) resetToStart();
    playing = true;
    setPlayLabel();
    preload();
    kick();
  }
  function pause() { playing = false; setPlayLabel(); }

  playBtn.addEventListener('click', () => (playing ? pause() : play()));
  restartBtn.addEventListener('click', () => { cancelAuto(); resetToStart(); play(); });
  range.addEventListener('input', () => {
    cancelAuto();
    if (playing) pause();
    t = Math.min(S.end, +range.value);
    if (t >= S.end) { final = true; idx = S.ev.length; }
    else { final = false; idx = 0; while (idx < S.ev.length && S.ev[idx].day <= t) idx++; }
    rebuildStacks();
    applyState(true);
  });

  // ---------- season ----------
  function start(year) {
    cancelAuto();
    playing = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    gsap.killTweensOf(root.querySelectorAll('.race-cov, .race-row'));
    S = model(year);
    preloaded = false;
    title.textContent = `${year} standings${S.fin ? '' : ' (in progress)'}`;
    range.max = String(S.end);
    playBtn.disabled = restartBtn.disabled = range.disabled = !S.ev.length;
    buildRows();
    disp.clear(); target.clear();
    for (const p of S.P) disp.set(p.player, p.pts || 0);
    t = S.end; idx = S.ev.length; final = true; tickerText = '';
    rebuildStacks();
    layout();
    applyState(false);
    setPlayLabel();

    const top = S.P[0];
    table.setAttribute('aria-label', `${year} standings${top ? `. ${S.fin ? 'Champion' : 'Leader'}: ${top.player}, ${fmt.pts(top.pts, 2)} points` : ''}`);
    const offSeason = S.ev.some((e) => !(e.row.rd && +e.row.rd.slice(0, 4) === year));
    const odd = S.P.filter((p) => Math.abs(rowSum(p) - (p.pts || 0)) >= 0.5);
    note.textContent = `Points are placed on each game's release date${offSeason ? ` (or 31 Dec if it has none in ${year})` : ''}, because the export has no score-change dates, and the last frame shows the official totals.`;
    const f = odd.length ? findings(odd.map((p) => `<b>${esc(p.player)}</b>'s official total is <span class="fig">${fmt.pts(p.pts, 2)}</span>, but the game rows add up to ${fmt.pts(rowSum(p), 2)}, so the bar drops at the end.`), { plain: true }) : h('span', { hidden: true });
    oddList.replaceWith(f);
    oddList = f;

    // Auto-play only when the table is on screen and the reader has not asked for reduced motion.
    const r = root.getBoundingClientRect();
    const onScreen = r.bottom > 0 && r.top < innerHeight;
    if (S.ev.length && onScreen && !reducedMotion()) autoTimer = setTimeout(() => { autoTimer = 0; play(); }, 600);
  }

  let lastW = 0, rt = 0;
  new ResizeObserver(() => {
    const w = root.clientWidth;
    if (Math.abs(w - lastW) < 2) return;
    lastW = w;
    clearTimeout(rt);
    rt = setTimeout(() => { if (S) layout(); }, 120);
  }).observe(root);

  season.on(start);
}
