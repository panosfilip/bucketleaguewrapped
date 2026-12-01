import '../../styles/sections/galaxy.css';
import gsap from 'gsap';
import { YEARS, Y, PLAYERS, allPicks, color, fmt, esc, h, findings, linear, clamp, reducedMotion, pname, gameTip, showTip, hideTip } from '../core.js';

// Galaxy: every picked standard game, hype factor (x) against critic score (y).
const LABEL_FONT = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let _ctx;
const textW = (s) => {
  if (!_ctx) { _ctx = document.createElement('canvas').getContext('2d'); _ctx.font = LABEL_FONT; }
  return _ctx.measureText(s).width;
};
const short = (s, n = 24) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function leastSquares(pts) {
  const n = pts.length;
  if (n < 2) return { a: 70, b: 0 };
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of pts) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; }
  const den = n * sxx - sx * sx;
  const b = den ? (n * sxy - sx * sy) / den : 0;
  return { a: (sy - b * sx) / n, b };
}

export default function mount(root) {
  // ---------- data ----------
  const dots = allPicks()
    .filter((r) => !r.cp && r.active && r.game && r.game.hype != null && r.cs != null)
    .map((r) => ({ r, x: r.game.hype, y: r.cs, pts: r.pts || 0, rd: r.rd || r.game.rd || `${r.y}-12-31` }));
  // The trend is fitted once over every dot, so the reference line stays put while filters change.
  const fit = leastSquares(dots);
  const pred = (x) => fit.a + fit.b * x;
  dots.forEach((d) => (d.res = d.y - pred(d.x)));
  const order = [...dots].sort((a, b) => a.rd.localeCompare(b.rd)); // release order for the entrance wave
  const maxAbs = Math.max(1, ...dots.map((d) => Math.abs(d.pts)));
  let phone = false;
  // radius by |points|: 2.5-6px on a phone, 4-11px wider
  const rOf = (d) => (phone ? 2.5 : 4) + (phone ? 3.5 : 7) * Math.sqrt(Math.abs(d.pts) / maxAbs);

  const yMin = Math.min(70, Math.floor(Math.min(...dots.map((d) => d.y)) / 10) * 10);
  const yMax = Math.min(100, Math.ceil(Math.max(...dots.map((d) => d.y)) / 10) * 10);
  const xMax = Math.min(100, Math.ceil(Math.max(...dots.map((d) => d.x)) / 10) * 10) || 100;

  // ---------- state ----------
  const selPlayers = new Set(); // empty = all
  let selYear = null; // null = all seasons
  const matches = (d) => (!selPlayers.size || selPlayers.has(d.r.player)) && (selYear == null || d.r.y === selYear);

  // ---------- controls ----------
  const playerChips = h('div', { class: 'chips scroll galaxy-chips', role: 'group', 'aria-label': 'Filter by player' });
  const yearChips = h('div', { class: 'chips scroll galaxy-chips', role: 'group', 'aria-label': 'Filter by season' });
  const allP = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'true' }, 'All players');
  allP.addEventListener('click', () => { selPlayers.clear(); syncChips(); applyFilter(); });
  playerChips.append(allP);
  const pBtns = PLAYERS.map((p) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', html: pname(p) });
    b.addEventListener('click', () => { selPlayers.has(p) ? selPlayers.delete(p) : selPlayers.add(p); if (selPlayers.size === PLAYERS.length) selPlayers.clear(); syncChips(); applyFilter(); });
    playerChips.append(b);
    return [p, b];
  });
  const yBtns = [null, ...YEARS].map((y) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(y == null) }, y == null ? 'All seasons' : String(y));
    b.addEventListener('click', () => { selYear = y; syncChips(); applyFilter(); renderTable(); });
    yearChips.append(b);
    return [y, b];
  });
  function syncChips() {
    allP.setAttribute('aria-pressed', String(!selPlayers.size));
    pBtns.forEach(([p, b]) => b.setAttribute('aria-pressed', String(selPlayers.has(p))));
    yBtns.forEach(([y, b]) => b.setAttribute('aria-pressed', String(y === selYear)));
  }

  const plotBox = h('div', { class: 'galaxy-plot' });
  const legend = h('ul', { class: 'legend galaxy-legend' }, [
    h('li', {}, 'Dot colour = owner. Dot size = fantasy points won or lost. Tap a dot for the game.'),
  ]);
  const panel = h('div', { class: 'panel' }, [
    h('div', { class: 'panel-head' }, [h('span', {}, 'Hype factor against critic score'), h('span', { class: 'galaxy-count' })]),
    h('div', { class: 'panel-body' }, [playerChips, yearChips, plotBox, legend]),
  ]);
  const tableWrap = h('div', { class: 'galaxy-table' });
  let plotFind = h('ul');
  panel.querySelector('.panel-body').insertBefore(plotFind, plotBox);
  root.classList.add('galaxy-root');
  root.append(panel, tableWrap);
  const countEl = panel.querySelector('.galaxy-count');

  // ---------- plot ----------
  let baseY = 0, W = 0, svg, gDots, gLabels, trendPath, sx, sy, circles = new Map(), played = false, selected = null, tl;
  const M = { l: 34, r: 12, t: 24, b: 40 };

  function render() {
    const w = Math.round(plotBox.clientWidth);
    if (!w || w === W) return;
    W = w;
    if (tl) tl.kill();
    gsap.killTweensOf(plotBox.querySelectorAll('*'));
    hideTip();
    phone = w < 480;
    const H = phone ? Math.round(w * 1.02) : Math.round(clamp(w * 0.56, 380, 600));
    sx = linear(0, xMax, M.l, w - M.r);
    sy = linear(yMin, yMax, H - M.b, M.t);
    const f = (n) => Math.round(n * 10) / 10;

    svg = h('svg', { class: 'chart galaxy-svg', viewBox: `0 0 ${w} ${H}`, width: w, height: H, role: 'img' });
    // grid + axes
    const grid = h('g', { class: 'axis' });
    const xStep = phone ? 20 : 10;
    for (let v = 0; v <= xMax; v += xStep) {
      grid.append(h('line', { class: 'gridline', x1: f(sx(v)), x2: f(sx(v)), y1: M.t, y2: H - M.b }));
      grid.append(h('text', { x: f(sx(v)), y: H - M.b + 15, 'text-anchor': 'middle' }, String(v)));
    }
    for (let v = yMin; v <= yMax; v += 10) {
      grid.append(h('line', { class: 'gridline', x1: M.l, x2: w - M.r, y1: f(sy(v)), y2: f(sy(v)) }));
      grid.append(h('text', { x: M.l - 6, y: f(sy(v)) + 4, 'text-anchor': 'end' }, String(v)));
    }
    grid.append(h('text', { x: w - M.r, y: H - 6, 'text-anchor': 'end', class: 'galaxy-axt' }, 'Hype factor before release'));
    grid.append(h('text', { x: 4, y: 12, 'text-anchor': 'start', class: 'galaxy-axt' }, 'Critic score'));
    svg.append(grid);

    // corner labels (also obstacles for the game labels)
    const obstacles = [];
    const corner = (text, x, y, anchor) => {
      const tw = textW(text);
      const x0 = anchor === 'end' ? x - tw : x;
      obstacles.push({ x0: x0 - 3, x1: x0 + tw + 3, y0: y - 11, y1: y + 3 });
      return h('text', { class: 'galaxy-corner', x, y, 'text-anchor': anchor }, text);
    };
    const corners = [
      corner('Sleepers', M.l + 6, M.t + 12, 'start'),
      corner('Delivered', w - M.r - 6, M.t + 12, 'end'),
      corner('Nobody expected much', M.l + 6, H - M.b - 7, 'start'),
      corner('Flops', w - M.r - 6, H - M.b - 7, 'end'),
    ];

    // zero-points line at critic 70
    const y70 = f(sy(70));
    svg.append(h('line', { class: 'galaxy-zero', x1: M.l, x2: w - M.r, y1: y70, y2: y70 }));
    // trend line, clipped to the plot
    const tx0 = 0, tx1 = xMax;
    const ty0 = clamp(pred(tx0), yMin, yMax), ty1 = clamp(pred(tx1), yMin, yMax);
    trendPath = h('line', { class: 'galaxy-trend', x1: f(sx(tx0)), y1: f(sy(ty0)), x2: f(sx(tx1)), y2: f(sy(ty1)) });
    // "what hype predicts" sits at the right end of the trend line, above it (below it if the top corner is in the way)
    const tEndY = sy(ty1);
    const tRight = w - M.r - 4, tlw = textW('what hype predicts');
    const tY = tEndY - 7 - 11 < M.t + 16 ? tEndY + 16 : tEndY - 7;
    const trendLbl = h('text', { class: 'galaxy-ref', x: tRight, y: f(tY), 'text-anchor': 'end' }, 'what hype predicts');
    obstacles.push({ x0: tRight - tlw - 2, x1: tRight + 2, y0: tY - 11, y1: tY + 3 });
    // "70 = zero points" sits at the right end of the 70 line; it flips below the line when it would meet the trend label
    const zlw = textW('70 = zero points');
    let zY = y70 - 5;
    if (Math.abs(zY - tY) < 15) zY = y70 + 15;
    if (Math.abs(zY - tY) < 15) zY = y70 - 5 - 15;
    const zeroLbl = h('text', { class: 'galaxy-ref', x: tRight, y: f(zY), 'text-anchor': 'end' }, '70 = zero points');
    obstacles.push({ x0: tRight - zlw - 2, x1: tRight + 2, y0: zY - 11, y1: zY + 3 });
    svg.append(trendPath);

    // dots
    gDots = h('g', { class: 'galaxy-dots' });
    circles = new Map();
    const base = H - M.b;
    baseY = base;
    for (const d of order) {
      d.cx = f(sx(d.x)); d.cy = f(sy(d.y)); d.rad = f(rOf(d));
      const c = h('circle', { cx: d.cx, cy: d.cy, r: d.rad, style: { fill: color(d.r.player) }, 'fill-opacity': phone ? 0.85 : null });
      circles.set(d, c);
      gDots.append(c);
    }
    svg.append(gDots, ...corners, zeroLbl, trendLbl);
    gLabels = h('g', { class: 'galaxy-labels' });
    svg.append(gLabels);
    svg._obstacles = obstacles;

    // one hit layer: find the nearest visible dot (tap targets stay large even when dots are small)
    const hit = h('rect', { x: M.l, y: M.t, width: w - M.l - M.r, height: H - M.t - M.b, fill: 'transparent', class: 'galaxy-hit' });
    hit.addEventListener('click', onPick);
    hit.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') onPick(e, true); });
    hit.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hideTip(); mark(null); } });
    svg.append(hit);

    plotBox.replaceChildren(svg);
    applyFilter(true);

    if (!played && !reducedMotion()) {
      armEntrance(trendLbl, zeroLbl);
    } else {
      played = true;
    }
  }

  function armEntrance(trendLbl, zeroLbl) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      playEntrance(trendLbl, zeroLbl);
    }, { threshold: 0.3 });
    io.observe(plotBox);
    plotBox._io && plotBox._io.disconnect();
    plotBox._io = io;
  }

  function playEntrance(trendLbl, zeroLbl) {
    played = true;
    const els = order.map((d) => circles.get(d));
    // start state is applied only now, when the animation begins (final state is what renders at mount)
    gsap.set(els, { attr: { cy: baseY } });
    gsap.set([trendPath, trendLbl, zeroLbl, gLabels], { opacity: 0 });
    const total = Math.min(2.4, 0.008 * els.length + 0.6);
    const len = Math.hypot(trendPath.x2.baseVal.value - trendPath.x1.baseVal.value, trendPath.y2.baseVal.value - trendPath.y1.baseVal.value);
    tl = gsap.timeline({
      onInterrupt: finish, // never leave anything half way
    });
    tl.to(els, { attr: { cy: (i) => order[i].cy }, duration: 0.9, ease: 'expo.out', stagger: { amount: total } }, 0)
      .to(zeroLbl, { opacity: 1, duration: 0.4 }, 0.2)
      .set(trendPath, { opacity: 1, strokeDasharray: len, strokeDashoffset: len })
      .to(trendPath, { strokeDashoffset: 0, duration: 0.9, ease: 'power3.out' })
      .to([trendLbl, gLabels], { opacity: 1, duration: 0.4 }, '-=0.3')
      .set(trendPath, { clearProps: 'strokeDasharray,strokeDashoffset' });
    function finish() {
      order.forEach((d) => circles.get(d)?.setAttribute('cy', d.cy));
      gsap.set([trendPath, trendLbl, zeroLbl, gLabels], { opacity: 1, clearProps: 'strokeDasharray,strokeDashoffset' });
    }
  }

  function mark(d) {
    if (selected) circles.get(selected)?.classList.remove('on');
    selected = d;
    if (d) { const c = circles.get(d); c.classList.add('on'); gDots.append(c); }
  }

  function onPick(e, hover = false) {
    const box = svg.getBoundingClientRect();
    const px = (e.clientX - box.left) * (W / box.width), py = (e.clientY - box.top) * (W / box.width);
    let best = null, bd = 24 * 24;
    for (const d of dots) {
      if (!matches(d)) continue;
      const dd = (d.cx - px) ** 2 + (d.cy - py) ** 2;
      if (dd < bd) { bd = dd; best = d; }
    }
    if (!best) { hideTip(); mark(null); return; }
    if (!hover && best === selected) { hideTip(); mark(null); return; }
    e.stopPropagation();
    mark(best);
    showTip(circles.get(best), tipFor(best));
  }

  function tipFor(d) {
    const r = d.r;
    return gameTip(r.g, [
      ['Owner', pname(r.player)],
      ['Season', r.y],
      ['Publisher', esc(r.pub)],
      ['Hype factor', fmt.pts(d.x)],
      ['Critic score', fmt.pts(d.y)],
      ['Points', fmt.signed(r.pts)],
      r.pick != null ? ['Drafted', `pick ${r.pick}`] : r.bid != null ? ['Bid', fmt.money(r.bid)] : null,
      ['vs what hype predicts', fmt.signed(d.res)],
    ], r.n);
  }

  // ---------- generated findings (ties named, unfinished seasons flagged) ----------
  const r1 = (v) => Math.round(v * 10) / 10;
  const andJoin = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const live = (y) => !Y(y).finished;
  function plotFindings(on, best, worst) {
    const so = selYear != null && live(selYear) ? ' so far' : '';
    const tag = (ds) => {
      if (selYear != null) return '';
      const ys = [...new Set(ds.filter((d) => live(d.r.y)).map((d) => d.r.y))];
      return ys.length ? ` (${ys.join(', ')} still in progress)` : '';
    };
    const name = (ds) => andJoin(ds.map((d) => `<b>${esc(d.r.n)}</b> (<b>${esc(d.r.player)}</b>, ${d.r.y})`));
    const out = [];
    const bt = on.filter((d) => Math.abs(d.res - best.res) < 1e-6);
    const wt = on.filter((d) => Math.abs(d.res - worst.res) < 1e-6);
    if (best.res > 0) out.push(bt.length === 1
      ? `${name(bt)} beat its hype by the most${so}: <span class="fig">${fmt.signed(best.res)}</span> critic points${tag(bt)}.`
      : `${name(bt)} tie for beating their hype by the most${so}: <span class="fig">${fmt.signed(best.res)}</span> each${tag(bt)}.`);
    if (worst.res < 0) out.push(wt.length === 1
      ? `${name(wt)} fell furthest below its hype${so}: <span class="fig">${fmt.signed(worst.res)}</span>${tag(wt)}.`
      : `${name(wt)} tie for falling furthest below their hype${so}: <span class="fig">${fmt.signed(worst.res)}</span> each${tag(wt)}.`);
    if (so) out.push(`The ${selYear} season is still in progress, so these numbers will change.`);
    return out;
  }

  // ---------- filtering ----------
  function applyFilter(instant = false) {
    if (!svg) return;
    const on = dots.filter(matches);
    countEl.textContent = `${on.length} game${on.length === 1 ? '' : 's'}`;
    for (const d of dots) {
      const c = circles.get(d);
      const o = matches(d) ? 1 : 0.08;
      if (instant || reducedMotion()) { gsap.killTweensOf(c, 'opacity'); c.style.opacity = o; } else gsap.to(c, { opacity: o, duration: 0.45, ease: 'power3.out', overwrite: 'auto' });
    }
    on.forEach((d) => gDots.append(circles.get(d))); // matching dots sit on top
    if (selected && !matches(selected)) { hideTip(); mark(null); }
    placeLabels(on, instant);
    const sl = [...on].sort((a, b) => b.res - a.res);
    const best = sl[0], worst = sl[sl.length - 1];
    const nf = findings(on.length ? plotFindings(on, best, worst) : ['No games match this filter.']);
    plotFind.replaceWith(nf);
    plotFind = nf;
    svg.setAttribute('aria-label', on.length
      ? `Scatter of ${on.length} games, hype factor against critic score. Higher hype predicts about ${fmt.pts(fit.b * 10)} more critic points per 10 hype. Biggest sleeper: ${best.r.n} (${fmt.signed(best.res)} over the trend). Biggest flop: ${worst.r.n} (${fmt.signed(worst.res)}).`
      : 'No games match the filter.');
  }

  function placeLabels(on, instant) {
    gLabels.replaceChildren();
    if (!on.length) return;
    const byRes = [...on].sort((a, b) => b.res - a.res);
    const k = phone ? 2 : 3;
    const picks = [...byRes.slice(0, k).filter((d) => d.res > 0), ...byRes.slice(-k).reverse().filter((d) => d.res < 0)];
    const boxW = W, boxH = +svg.getAttribute('height');
    const taken = [...svg._obstacles];
    // dots of the labelled games are obstacles too
    picks.forEach((d) => taken.push({ x0: d.cx - d.rad, x1: d.cx + d.rad, y0: d.cy - d.rad, y1: d.cy + d.rad }));
    const hitAny = (b) => taken.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    for (const d of picks) {
      const text = short(d.r.n, phone ? 18 : 30);
      const tw = textW(text);
      const g = d.rad + 4;
      const cands = [
        { x: d.cx + g, y: d.cy + 4, a: 'start' },
        { x: d.cx - g, y: d.cy + 4, a: 'end' },
        { x: d.cx - tw / 2, y: d.cy - g - 2, a: 'start' },
        { x: d.cx - tw / 2, y: d.cy + g + 11, a: 'start' },
        { x: d.cx + g, y: d.cy - g, a: 'start' },
        { x: d.cx - g, y: d.cy - g, a: 'end' },
        { x: d.cx + g, y: d.cy + g + 8, a: 'start' },
        { x: d.cx - g, y: d.cy + g + 8, a: 'end' },
      ];
      let done = null;
      for (const c of cands) {
        const x0 = c.a === 'end' ? c.x - tw : c.x;
        const b = { x0: x0 - 2, x1: x0 + tw + 2, y0: c.y - 11, y1: c.y + 3 };
        if (b.x0 < M.l || b.x1 > boxW - M.r || b.y0 < M.t || b.y1 > boxH - M.b) continue;
        if (hitAny(b)) continue;
        done = { ...c, b };
        break;
      }
      if (!done) continue; // no clean spot: leave this one to the tap tip
      taken.push(done.b);
      gLabels.append(h('text', { class: 'galaxy-name', x: Math.round(done.x), y: Math.round(done.y), 'text-anchor': done.a }, text));
    }
    if (!instant && played && !reducedMotion()) gsap.fromTo(gLabels, { opacity: 0 }, { opacity: 1, duration: 0.4, delay: 0.15, overwrite: true });
  }

  // ---------- per-player table ----------
  function renderTable() {
    const rows = PLAYERS.map((p) => {
      const mine = dots.filter((d) => d.r.player === p && (selYear == null || d.r.y === selYear));
      const avg = mine.length ? mine.reduce((s, d) => s + d.res, 0) / mine.length : null;
      return { p, n: mine.length, avg };
    }).sort((a, b) => (a.avg == null) - (b.avg == null) || (b.avg ?? 0) - (a.avg ?? 0));
    const played_ = rows.filter((r) => r.avg != null);
    const m = Math.max(1, ...played_.map((r) => Math.abs(r.avg)));
    const scope = selYear == null ? 'across all seasons' : `in ${selYear}`;
    const tbody = h('tbody', {}, rows.map((r) => {
      const bar = r.avg == null ? h('span', { class: 'galaxy-na' }, 'did not play') : h('div', { class: 'galaxy-bar' }, [
        h('i', { class: r.avg >= 0 ? 'up' : 'down', style: { '--w': `${(Math.abs(r.avg) / m) * 50}%` } }),
      ]);
      return h('tr', {}, [
        h('td', { html: pname(r.p) }),
        h('td', { class: 'n' }, r.n ? String(r.n) : '--'),
        h('td', { class: 'galaxy-barcell' }, bar),
        h('td', { class: 'n' }, r.avg == null ? '--' : fmt.signed(r.avg)),
      ]);
    }));
    const table = h('table', { class: 'fc-table galaxy-eye' }, [
      h('thead', {}, h('tr', {}, [h('th', {}, 'Player'), h('th', { class: 'n' }, 'Games'), h('th', { class: 'galaxy-barhead' }, [h('span', {}, 'burned'), h('span', {}, 'sleepers')]), h('th', { class: 'n' }, 'Avg')])),
      tbody,
    ]);
    const items = [];
    if (played_.length >= 2) {
      const so = selYear != null && live(selYear) ? ' so far' : '';
      const hi = played_[0].avg, lo = played_[played_.length - 1].avg; // exact values: a tie must be real, not made by rounding
      const nm = (v) => played_.filter((r) => Math.abs(r.avg - v) < 1e-6).map((r) => `<b>${esc(r.p)}</b>`);
      const tops = nm(hi), lows = nm(lo);
      if (hi > 0) items.push(`${andJoin(tops)} ${tops.length > 1 ? 'share' : 'has'} the best eye for sleepers${so}: <span class="fig">${fmt.signed(hi, 2)}</span> per game ${scope}.`);
      if (lo < 0) items.push(`${andJoin(lows)} ${lows.length > 1 ? 'were' : 'was'} most burned by hype${so}: <span class="fig">${fmt.signed(lo, 2)}</span> per game.`);
      if (selYear == null && YEARS.some(live)) items.push(`${YEARS.filter(live).join(', ')} is still in progress and counts here.`);
    }
    tableWrap.replaceChildren(findings(items, { plain: true }), h('div', { class: 'panel' }, [
      h('div', { class: 'panel-head' }, [h('span', {}, 'Best eye for sleepers / Most burned by hype')]),
      h('div', { class: 'panel-body flush' }, table),
    ]), h('p', { class: 'note' }, `Avg is the critic points a player's games landed above (+) or below (−) the trend line, averaged per game ${scope}.`));
  }

  // ---------- go ----------
  renderTable();
  render();
  let t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(render, 150); }).observe(plotBox);
  document.addEventListener('pointerdown', (e) => { if (selected && svg && !svg.contains(e.target)) mark(null); }, true);
}
