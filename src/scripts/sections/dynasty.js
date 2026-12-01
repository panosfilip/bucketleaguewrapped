import '../../styles/sections/dynasty.css';
import gsap from 'gsap';
import { YEARS, Y, PLAYERS, pubs, pubOf, color, fmt, esc, h, reducedMotion, bindTip, hideTip } from '../core.js';

// Bump chart: finishing rank per season, one line per player.
export default function mount(root) {
  root.classList.add('dynasty');
  const players = PLAYERS.filter((p) => YEARS.some((y) => pubOf(y, p)));
  const yearLabel = (y) => (Y(y).finished ? String(y) : `${y} (so far)`);
  let focus = null;
  let mode = reducedMotion() ? 'final' : 'pre'; // pre -> anim -> final
  let tl = null;
  let svg = null;

  // Summary for screen readers, computed from the data.
  const finished = YEARS.filter((y) => Y(y).finished);
  const titles = {};
  finished.forEach((y) => { const c = pubs(y)[0]; if (c) titles[c.player] = (titles[c.player] || 0) + 1; });
  const titleList = Object.entries(titles).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(', ');
  const open = YEARS.filter((y) => !Y(y).finished);
  const summary = `Finishing rank of each player per season, ${YEARS[0]} to ${YEARS[YEARS.length - 1]}. Titles: ${titleList || 'none yet'}.`
    + open.map((y) => ` ${y} is in progress and ${pubs(y)[0]?.player || 'nobody'} leads.`).join('');

  const chipAll = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', onclick: () => setFocus(null) }, 'All players');
  const chipEls = new Map(players.map((p) => [p, h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => setFocus(focus === p ? null : p) }, [h('i', { class: 'pdot', style: { '--c': color(p) } }), p])]));
  const chips = h('div', { class: 'chips scroll dynasty-chips', role: 'group', 'aria-label': 'Focus one player' }, [chipAll, ...chipEls.values()]);
  const wrap = h('div', { class: 'dynasty-wrap' });
  const detail = h('div', { class: 'dynasty-detail', 'aria-live': 'polite' });
  root.append(chips, h('div', { class: 'panel dynasty-panel' }, wrap),
    h('p', { class: 'note' }, 'Tap a dot for the publisher name and points. The dashed segment leads into a season that is still in progress, so its ranks can change.'),
    detail);

  function draw(extra = 0) {
    if (tl) { tl.kill(); tl = null; }
    hideTip();
    const W = wrap.clientWidth;
    if (W < 200) return false; // not laid out yet: the ResizeObserver will call again
    const phone = W < 560;
    const n = YEARS.length;
    const maxRank = Math.max(...YEARS.map((y) => Y(y).pubs.length));
    const rowH = phone ? 38 : 46;
    const headH = 44;
    const r = phone ? 10 : 12;
    const fs = phone ? 12 : 13;
    const labelW = Math.min(160, Math.max(...players.map((p) => p.length)) * fs * 0.6 + 16 + extra);
    const padL = r + 10;
    const step = (W - padL - labelW - r - 6) / Math.max(1, n - 1);
    const x = (i) => padL + i * step;
    const yR = (rank) => headH + (rank - 0.5) * rowH;
    const H = headH + maxRank * rowH + 6;
    const clipId = `dyn-clip-${Math.random().toString(36).slice(2, 8)}`;

    svg = h('svg', { class: 'chart dynasty-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': summary });
    const clipRect = h('rect', { x: 0, y: 0, width: mode === 'final' ? W : 0, height: H });
    svg.append(h('defs', {}, h('clipPath', { id: clipId }, clipRect)));

    // Gold header strip with the seasons, like a table head.
    svg.append(h('rect', { x: 0, y: 0, width: W, height: headH - 8, class: 'dynasty-headbar' }));
    YEARS.forEach((y, i) => {
      const t = h('text', { x: x(i), y: Y(y).finished ? (headH - 8) / 2 + 4.5 : 15, 'text-anchor': 'middle', class: 'dynasty-year' }, String(y));
      if (!Y(y).finished) t.append(h('tspan', { x: x(i), dy: 13, class: 'dynasty-sofar' }, '(so far)'));
      svg.append(t);
    });

    // Hairline grid: one row per rank, one column per season.
    const grid = h('g', { class: 'dynasty-grid', 'aria-hidden': 'true' });
    for (let k = 1; k <= maxRank; k++) grid.append(h('line', { x1: 0, x2: W, y1: yR(k), y2: yR(k), class: 'gridline' }));
    YEARS.forEach((_, i) => grid.append(h('line', { x1: x(i), x2: x(i), y1: headH - 8, y2: H, class: 'gridline' })));
    svg.append(grid);

    const lines = h('g', { 'clip-path': `url(#${clipId})` });
    const dots = h('g');
    const labels = h('g');
    svg.append(lines, dots, labels);
    const dotsByCol = YEARS.map(() => []);
    const labelEls = [];

    for (const p of players) {
      const lg = h('g', { 'data-p': p });
      const dg = h('g', { 'data-p': p });
      for (let i = 0; i < n - 1; i++) {
        const a = pubOf(YEARS[i], p), b = pubOf(YEARS[i + 1], p);
        if (!a || !b) continue; // a missing season leaves a gap
        const x0 = x(i), x1 = x(i + 1), y0 = yR(a.rank), y1 = yR(b.rank), mx = (x1 - x0) / 2;
        lg.append(h('path', {
          d: `M${x0} ${y0}C${x0 + mx} ${y0} ${x1 - mx} ${y1} ${x1} ${y1}`,
          class: 'dynasty-line' + (Y(YEARS[i + 1]).finished ? '' : ' is-open'),
          style: { stroke: color(p) },
        }));
      }
      YEARS.forEach((y, i) => {
        const pub = pubOf(y, p);
        if (!pub) return;
        const pop = h('g', { class: 'dynasty-pop' }, [
          h('circle', { r: Math.max(r + 7, 18), class: 'dynasty-hit' }),
          h('circle', { r, style: { fill: color(p) } }),
          h('text', { 'text-anchor': 'middle', dy: '0.35em', class: 'dynasty-rank' }, String(pub.rank)),
        ]);
        const dot = h('g', { class: 'dynasty-dot', transform: `translate(${x(i)} ${yR(pub.rank)})` }, pop);
        bindTip(dot, () => `<div class="gc-name">${esc(pub.name)}</div><dl><dt>Player</dt><dd>${esc(p)}</dd><dt>Season</dt><dd>${yearLabel(y)}</dd><dt>Rank</dt><dd>${fmt.ord(pub.rank)}</dd><dt>Points</dt><dd>${fmt.pts(pub.pts, 2)}</dd></dl>`);
        dg.append(dot);
        dotsByCol[i].push(pop);
      });
      lines.append(lg);
      dots.append(dg);
      // Direct label at the player's last season.
      let li = -1;
      YEARS.forEach((y, i) => { if (pubOf(y, p)) li = i; });
      if (li >= 0) labelEls.push({ p, x: x(li) + r + 6, y: yR(pubOf(YEARS[li], p).rank) });
    }

    // Dodge labels that share a column so they never overlap.
    const byX = new Map();
    labelEls.forEach((l) => { const k = Math.round(l.x); if (!byX.has(k)) byX.set(k, []); byX.get(k).push(l); });
    const gap = fs + 2;
    for (const list of byX.values()) {
      list.sort((a, b) => a.y - b.y);
      for (let i = 1; i < list.length; i++) if (list[i].y - list[i - 1].y < gap) list[i].y = list[i - 1].y + gap;
      const over = list.length ? list[list.length - 1].y - (H - 8) : 0;
      if (over > 0) list.forEach((l) => (l.y -= over));
    }
    const labelNodes = labelEls.map((l) => {
      const t = h('text', { x: l.x, y: l.y, dy: '0.35em', class: 'dynasty-label', 'data-p': l.p }, l.p);
      labels.append(t);
      return t;
    });

    wrap.replaceChildren(svg);
    // Keep every name label inside the SVG: measure the real text and widen the label column if needed.
    if (!extra) {
      let over = 0;
      for (const t of labelNodes) { try { over = Math.max(over, t.getBBox().x + t.getBBox().width - (W - 4)); } catch { /* not rendered */ } }
      if (over > 0.5) return draw(Math.ceil(over) + 4);
    }
    applyFocus();

    if (mode === 'pre') {
      dotsByCol.flat().forEach((d) => gsap.set(d, { scale: 0, transformOrigin: '50% 50%' }));
      gsap.set(labelNodes, { opacity: 0 });
      svg.__run = () => run(clipRect, dotsByCol, labelNodes, x, W);
      if (inView) svg.__run();
    }
    return true;
  }

  // Motion moment: the lines draw left to right one season at a time and each season's dots pop
  // as the line reaches them. A clip sweep is used rather than stroke-dashoffset so the dashed
  // in-progress segment draws the same way as the solid ones.
  function run(clipRect, dotsByCol, labelNodes, x, W) {
    mode = 'anim';
    const seg = 0.42;
    tl = gsap.timeline({ onComplete: () => { mode = 'final'; tl = null; } });
    tl.to(dotsByCol[0], { scale: 1, duration: 0.35, ease: 'back.out(2.4)', stagger: 0.03 }, 0);
    for (let i = 1; i < dotsByCol.length; i++) {
      const t0 = 0.15 + (i - 1) * seg;
      tl.to(clipRect, { attr: { width: x(i) }, duration: seg, ease: 'power2.inOut' }, t0);
      tl.to(dotsByCol[i], { scale: 1, duration: 0.35, ease: 'back.out(2.4)', stagger: 0.03 }, t0 + seg - 0.08);
    }
    const tEnd = 0.15 + (dotsByCol.length - 1) * seg;
    tl.set(clipRect, { attr: { width: W } }, tEnd);
    tl.to(labelNodes, { opacity: 1, duration: 0.4, ease: 'power3.out', stagger: 0.04 }, tEnd - 0.1);
  }

  function applyFocus() {
    if (!svg) return;
    svg.classList.toggle('is-focus', !!focus);
    svg.querySelectorAll('[data-p]').forEach((n) => {
      const on = n.dataset.p === focus;
      n.classList.toggle('on', on);
      if (on) n.parentNode.append(n); // draw the focused player on top
    });
  }

  function setFocus(p) {
    focus = p;
    chipAll.setAttribute('aria-pressed', String(!p));
    chipEls.forEach((c, k) => c.setAttribute('aria-pressed', String(k === p)));
    applyFocus();
    renderDetail();
  }

  function renderDetail() {
    if (!focus) { detail.replaceChildren(); return; }
    const rows = YEARS.map((y) => [y, pubOf(y, focus)]).filter(([, pub]) => pub);
    const trs = rows.map(([y, pub]) => h('tr', {}, [
      h('td', {}, yearLabel(y)),
      h('td', {}, pub.name),
      h('td', { class: 'n' }, fmt.ord(pub.rank)),
      h('td', { class: 'n' }, fmt.pts(pub.pts, 2)),
    ]));
    detail.replaceChildren(
      h('h3', { class: 'dynasty-h3' }, [h('span', { class: 'pname' }, [h('i', { class: 'pdot', style: { '--c': color(focus) } }), `${focus}'s publishers`])]),
      h('table', { class: 'fc-table dynasty-table' }, [
        h('thead', {}, h('tr', {}, [h('th', {}, 'Season'), h('th', {}, 'Publisher'), h('th', { class: 'n' }, 'Rank'), h('th', { class: 'n' }, 'Pts')])),
        h('tbody', {}, trs),
      ]),
    );
    if (!reducedMotion()) gsap.fromTo(trs, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out', stagger: 0.04, clearProps: 'opacity,transform' });
  }

  // Draw only once the container has a real width (lazy mount, hidden or mid-layout pages report 0),
  // and redraw whenever the width changes. The draw-in plays when the chart is 30% in view.
  let inView = false;
  let lastW = 0, rt = 0;
  if (mode === 'pre') {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      inView = true;
      if (mode === 'pre' && svg && svg.__run) svg.__run();
    }, { threshold: 0.3 });
    io.observe(wrap);
  }
  new ResizeObserver(() => {
    const w = wrap.clientWidth;
    if (w < 200 || Math.abs(w - lastW) < 2) return;
    const first = !lastW;
    lastW = w;
    clearTimeout(rt);
    if (first) { draw(); return; }
    rt = setTimeout(() => {
      if (mode === 'anim') mode = 'final'; // an interrupted draw ends in the final state
      draw();
    }, 150);
  }).observe(wrap);
}
