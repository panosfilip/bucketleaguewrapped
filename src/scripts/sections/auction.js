import '../../styles/sections/auction.css';
import gsap from 'gsap';
import { YEARS, Y, PLAYERS, pubs, allPicks, game, color, colorHex, pname, esc, fmt, h, coverHtml, gameTip, bindTip, season, reducedMotion, clamp, findings } from '../core.js';

const B = (x) => `<b>${esc(x)}</b>`;
const F = (x) => `<span class="fig">${esc(x)}</span>`;
const and = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const byBid = (r) => !r.pick && r.bid != null;
const once = (el, fn, opts = { threshold: 0.3 }) => {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, opts);
  io.observe(el);
  return io;
};
const panel = (title, cls) => {
  const head = h('div', { class: 'panel-head' }, h('span', {}, title));
  const body = h('div', { class: 'panel-body' });
  const el = h('div', { class: `panel auction-panel ${cls}` }, [head, body]);
  return { el, head, body };
};

export default function mount(root) {
  root.classList.add('auction');
  const bank = panel('The bank', 'auction-bank');
  const wars = panel('Bidding wars', 'auction-wars');
  const buys = panel('Best and worst buys', 'auction-buys');
  root.append(bank.el, wars.el, buys.el);
  mountBank(bank);
  mountWars(wars);
  mountBuys(buys);
}

/* ---------------- (a) The bank ---------------- */
function mountBank({ head, body }) {
  const title = head.firstChild;
  let sentence = h('ul', { class: 'findings' });
  const list = h('div', { class: 'auction-bank-list' });
  body.append(sentence, list, h('p', { class: 'note' }, 'Spent includes games later dropped. Points come only from games bought with bids.'));

  // Across finished seasons: who never spent the most.
  const hoard = {};
  const played = {};
  for (const y of YEARS) if (Y(y).finished) for (const p of Y(y).pubs) {
    hoard[p.player] = (hoard[p.player] || 0) + (p.budget || 0);
    played[p.player] = (played[p.player] || 0) + 1;
  }
  const hoardSorted = Object.entries(hoard).sort((a, b) => b[1] - a[1]);
  const hoarders = hoardSorted.filter(([, v], i) => i < 3 || (hoardSorted[2] && v === hoardSorted[2][1]));
  const finishedN = YEARS.filter((y) => Y(y).finished).length;

  let tl = null, seen = false, rows = [];

  function render(year) {
    if (tl) { tl.kill(); tl = null; }
    title.textContent = `The bank, ${year}`;
    list.textContent = '';
    const data = pubs(year).map((p) => {
      const bought = [...p.games, ...p.former].filter(byBid);
      const spent = bought.reduce((s, r) => s + r.bid, 0);
      const pts = bought.reduce((s, r) => s + (r.pts || 0), 0);
      return { p, spent, left: p.budget ?? 0, pts, ppd: spent ? pts / spent : null, n: bought.length };
    }).sort((a, b) => (b.ppd ?? -1e9) - (a.ppd ?? -1e9));

    const most = Math.max(...data.map((d) => d.left));
    const misers = data.filter((d) => d.left === most).map((d) => esc(d.p.player));
    const next = findings([
      `${and(misers.map((n) => `<b>${n}</b>`))} left ${F(fmt.money(most))} unspent in ${year}${Y(year).finished ? '' : ' so far'}.`,
      hoarders.length && finishedN && `Most money never spent in finished seasons: ${and(hoarders.map(([p, v]) => `<b>${esc(p)}</b> ${F(fmt.money(v))} over ${played[p]} season${played[p] === 1 ? '' : 's'}`))}.`,
    ]);
    sentence.replaceWith(next);
    sentence = next;

    rows = data.map((d) => {
      const scale = Math.max(100, d.spent + d.left);
      const sw = (d.spent / scale) * 100, lw = (d.left / scale) * 100;
      const spentEl = h('div', { class: 'auction-spent', style: { width: `${sw}%`, background: color(d.p.player) } });
      const leftEl = h('div', { class: 'auction-left', style: { width: `${lw}%` } });
      const spentTxt = h('b', {}, fmt.money(d.spent));
      const leftTxt = h('b', {}, fmt.money(d.left));
      const row = h('div', { class: 'auction-bank-row' }, [
        h('div', { class: 'auction-bank-top' }, [
          h('span', { html: pname(d.p.player) }),
          h('span', { class: 'auction-ppd' }, [h('b', {}, d.ppd == null ? '--' : fmt.pts(d.ppd, 2)), ' pts per $']),
        ]),
        h('div', { class: 'auction-bar', role: 'img', 'aria-label': `${d.p.player}: spent ${fmt.money(d.spent)}, ${fmt.money(d.left)} left, ${fmt.pts(d.pts)} points from bids` }, [spentEl, leftEl]),
        h('div', { class: 'auction-bank-meta' }, [
          h('span', {}, [spentTxt, ' spent']),
          h('span', {}, [leftTxt, ' left']),
          h('span', {}, [h('b', {}, fmt.pts(d.pts)), ` pts from ${d.n} bid${d.n === 1 ? '' : 's'}`]),
        ]),
      ]);
      list.append(row);
      return { d, sw, lw, spentEl, leftEl, spentTxt, leftTxt };
    });

    // Bars render final values at mount; play() sets the full-budget start state only when it begins.
    if (reducedMotion()) return;
    if (seen) play(0.12);
  }

  function finalBars() {
    for (const r of rows) {
      gsap.set(r.spentEl, { width: `${r.sw}%` });
      gsap.set(r.leftEl, { width: `${r.lw}%` });
      r.spentTxt.textContent = fmt.money(r.d.spent);
      r.leftTxt.textContent = fmt.money(r.d.left);
    }
  }

  // Every bar starts as a full, unspent $100 and drains; the spent part counts the dollars up.
  function play(stagger = 0.38) {
    if (tl) tl.kill();
    tl = gsap.timeline({ onComplete: finalBars, onInterrupt: finalBars });
    rows.forEach((r, i) => {
      const full = r.sw + r.lw;
      gsap.set(r.spentEl, { width: '0%' });
      gsap.set(r.leftEl, { width: `${full}%` });
      r.spentTxt.textContent = '$0';
      r.leftTxt.textContent = fmt.money(r.d.spent + r.d.left);
      const t = i * stagger;
      const n = { v: 0 };
      tl.to(r.spentEl, { width: `${r.sw}%`, duration: 0.9, ease: 'power3.out' }, t);
      tl.to(r.leftEl, { width: `${r.lw}%`, duration: 0.9, ease: 'power3.out' }, t);
      tl.to(n, { v: r.d.spent, duration: 0.9, ease: 'power3.out', onUpdate: () => {
        r.spentTxt.textContent = fmt.money(Math.round(n.v));
        r.leftTxt.textContent = fmt.money(Math.round(r.d.spent + r.d.left - n.v));
      } }, t);
    });
  }

  season.on(render);
  if (!reducedMotion()) once(list, () => { seen = true; play(); });
}

/* ---------------- (b) Bidding wars ---------------- */
function mountWars({ body }) {
  const picks = allPicks();
  const all = [];
  for (const y of YEARS) for (const st of Y(y).sets) {
    const byG = {};
    for (const b of st.bids) if (b.g && b.pl) (byG[b.g] ||= []).push(b);
    for (const [g, bs] of Object.entries(byG)) {
      // one bid per player: their highest
      const per = {};
      for (const b of bs) if (!per[b.pl] || b.amt > per[b.pl].amt) per[b.pl] = b;
      const bids = Object.values(per).sort((a, b) => (b.ok - a.ok) || b.amt - a.amt);
      if (bids.length < 2) continue;
      const win = bids[0].ok ? bids[0] : null;
      const second = win ? Math.max(...bids.slice(1).map((b) => b.amt)) : null;
      const row = win ? picks.find((r) => r.y === y && r.player === win.pl && r.g === g && !!r.cp === !!win.cp) : null;
      const mg = game(g);
      const cs = row ? (row.cs ?? (mg ? mg.cs : null)) : (mg ? mg.cs : null);
      let verdict = 'pending', pts = null;
      if (row && !row.active) verdict = 'dropped';
      else if (row && cs != null) { pts = row.pts || 0; verdict = pts >= 10 ? 'paid off' : pts < 0 ? 'backfired' : 'fine'; }
      all.push({ y, t: st.t, g, name: mg ? mg.n : (row ? row.n : ''), bids, win, margin: win ? win.amt - second : 0, cs, pts, verdict, row });
    }
  }
  const maxAmt = Math.max(1, ...all.flatMap((w) => w.bids.map((b) => b.amt)));

  // sentence
  const won = {}, lost = {};
  for (const w of all) for (const b of w.bids) {
    if (w.win && b === w.win) won[b.pl] = (won[b.pl] || 0) + 1;
    else lost[b.pl] = (lost[b.pl] || 0) + 1;
  }
  const leader = (o) => {
    const e = Object.entries(o).sort((a, b) => b[1] - a[1]);
    if (!e.length) return null;
    return { names: e.filter((x) => x[1] === e[0][1]).map((x) => esc(x[0])), n: e[0][1] };
  };
  const W = leader(won), L = leader(lost);
  const warLive = all.some((w) => !Y(w.y).finished) ? ' so far' : '';
  body.append(findings([
    W && `${and(W.names.map((n) => `<b>${n}</b>`))} won the most bidding wars${warLive}: ${F(W.n)}${W.names.length > 1 ? ' each' : ''}.`,
    L && `${and(L.names.map((n) => `<b>${n}</b>`))} lost the most${warLive}: ${F(L.n)}${L.names.length > 1 ? ' each' : ''}.`,
  ]));

  if (!all.length) { body.append(h('p', { class: 'note' }, 'No bidding wars in the data yet.')); return; }

  const sorts = [
    ['margin', 'Biggest margin', (a, b) => b.margin - a.margin || b.t.localeCompare(a.t)],
    ['closest', 'Closest', (a, b) => a.margin - b.margin || b.t.localeCompare(a.t)],
    ['latest', 'Latest', (a, b) => b.t.localeCompare(a.t)],
  ];
  let sortKey = 'margin', expanded = false, tl = null, seen = false;
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Sort bidding wars' });
  const chipEls = sorts.map(([k, label]) => {
    const c = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === sortKey), onclick: () => { sortKey = k; chipEls.forEach((x, i) => x.setAttribute('aria-pressed', String(sorts[i][0] === k))); draw(true); } }, label);
    chips.append(c);
    return c;
  });
  const list = h('ol', { class: 'auction-war-list' });
  const more = h('button', { type: 'button', class: 'btn ghost auction-more', onclick: () => { expanded = !expanded; draw(true); } });
  body.append(chips, list, all.length > 8 ? more : null,
    h('p', { class: 'note' }, `${all.length} game${all.length === 1 ? '' : 's'} where two or more players bid in the same week, across ${new Set(all.map((w) => w.t)).size} processing weeks. Paid off: 10+ points for the winner; backfired: below 0.`));

  function draw(animate) {
    if (tl) { tl.kill(); tl = null; }
    const sorted = [...all].sort(sorts.find((s) => s[0] === sortKey)[2]);
    const shown = expanded ? sorted : sorted.slice(0, 8);
    more.textContent = expanded ? 'Show fewer' : `Show all (${all.length})`;
    more.setAttribute('aria-expanded', String(expanded));
    list.textContent = '';
    const bars = [], stamps = [];
    for (const w of shown) {
      const bidRows = w.bids.map((b) => {
        const isWin = w.win && b === w.win;
        const bar = h('span', { class: 'auction-bidbar', style: { width: `${Math.max(2, (b.amt / maxAmt) * 100)}%`, background: color(b.pl) } });
        bars.push(bar);
        const badge = isWin ? h('span', { class: 'badge gold auction-won' }, 'won') : null;
        if (badge) stamps.push(badge);
        return h('li', { class: `auction-bid${isWin ? ' is-win' : ''}` }, [
          h('span', { class: 'auction-bid-who' }, [h('span', { html: pname(b.pl) }), badge]),
          h('span', { class: 'auction-bid-track' }, bar),
          h('span', { class: 'auction-bid-amt' }, h('b', {}, fmt.money(b.amt))),
        ]);
      });
      const vcls = { 'paid off': 'good', fine: 'fine', backfired: 'bad', pending: 'wait', dropped: 'wait' }[w.verdict];
      const cover = h('button', { type: 'button', class: 'auction-war-cover', 'aria-label': `${w.name} details`, html: coverHtml(w.g, 80) });
      bindTip(cover, () => gameTip(w.g, [['Season', String(w.y)], ['Critic', fmt.score(w.cs)], ['Winner', w.win ? pname(w.win.pl) : '--'], ['Margin', fmt.money(w.margin)]]));
      list.append(h('li', { class: 'auction-war' }, [
        cover,
        h('div', { class: 'auction-war-main' }, [
          h('div', { class: 'auction-war-title' }, [h('b', {}, w.name), h('span', {}, fmt.date(w.t))]),
          h('ul', { class: 'auction-bids' }, bidRows),
          h('div', { class: 'auction-war-out' }, [
            h('span', {}, ['Critic ', h('b', {}, fmt.score(w.cs))]),
            h('span', {}, ['Winner’s points ', h('b', {}, w.pts == null ? '--' : fmt.signed(w.pts))]),
            h('span', {}, ['Margin ', h('b', {}, fmt.money(w.margin))]),
            h('span', { class: `auction-verdict is-${vcls}` }, w.verdict),
          ]),
        ]),
      ]));
    }
    if (reducedMotion() || (!animate && !seen)) return;
    race(bars, stamps, animate && seen ? 0.5 : 1);
  }

  // Bid bars race out from zero, then the "won" badge stamps on.
  function race(bars, stamps, speed) {
    const done = () => { gsap.set(bars, { scaleX: 1 }); gsap.set(stamps, { scale: 1, opacity: 1 }); };
    tl = gsap.timeline({ onComplete: done, onInterrupt: done });
    gsap.set(bars, { scaleX: 0, transformOrigin: 'left center' });
    gsap.set(stamps, { scale: 2.2, opacity: 0 });
    tl.to(bars, { scaleX: 1, duration: 0.9 * speed, ease: 'expo.out', stagger: 0.035 * speed }, 0);
    tl.to(stamps, { scale: 1, opacity: 1, duration: 0.3, ease: 'power3.in', stagger: 0.08 * speed }, 0.6 * speed);
  }

  draw(false);
  if (!reducedMotion()) {
    // bars and badges render final at mount; race() sets the start state when the list is seen
    once(list, () => { seen = true; race([...list.querySelectorAll('.auction-bidbar')], [...list.querySelectorAll('.auction-won')], 1); }, { threshold: 0.15 });
  }
}

/* ---------------- (c) Best and worst buys ---------------- */
function mountBuys({ body }) {
  const pts = allPicks().filter((r) => byBid(r) && !r.cp);
  const scored = pts.filter((r) => r.cs != null || (r.pts != null && r.pts !== 0));
  const left = pts.length - scored.length;
  const owners = PLAYERS.filter((p) => scored.some((r) => r.player === p));

  const ppd = (r) => (r.pts || 0) / r.bid;
  const bargains = [...scored].filter((r) => r.bid >= 1).sort((a, b) => ppd(b) - ppd(a)).slice(0, 3);
  const flops = [...scored].filter((r) => (r.pts || 0) < 5 && !bargains.includes(r)).sort((a, b) => b.bid - a.bid || (a.pts || 0) - (b.pts || 0)).slice(0, 3);
  const labelled = new Map([...bargains.map((r) => [r, 'good']), ...flops.map((r) => [r, 'bad'])]);

  const b0 = bargains[0], f0 = flops[0];
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const bTies = b0 ? scored.filter((r) => r.bid >= 1 && same(ppd(r), ppd(b0))) : [];
  const fTies = f0 ? scored.filter((r) => (r.pts || 0) < 5 && r.bid === f0.bid && same(r.pts || 0, f0.pts || 0)) : [];
  const live = (y) => !Y(y).finished;
  const buy = (r) => `${B(r.player)}'s ${F(fmt.money(r.bid))} on ${B(r.n)} (${live(r.y) ? `${r.y} still in progress` : r.y})`;
  const soFar = (list) => (list.some((r) => live(r.y)) ? ' so far' : '');
  body.append(findings([
    b0 && `Best value${soFar(bTies)}: ${and(bTies.map(buy))}, ${F(fmt.pts(ppd(b0), 1))} points per dollar.`,
    f0 && `Costliest flop${soFar(fTies)}: ${and(fTies.map(buy))}, ${F(fmt.signed(f0.pts || 0))} points${fTies.length > 1 ? ' each' : ''}.`,
  ]));

  let filter = null;
  const chips = h('div', { class: 'chips scroll auction-chips', role: 'group', 'aria-label': 'Highlight a player' });
  const chipEls = [null, ...owners].map((p) => {
    const c = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(p === filter), onclick: () => setFilter(p) },
      p ? [h('i', { class: 'pdot', style: { '--c': color(p) } }), p] : 'All players');
    chips.append(c);
    return [p, c];
  });
  const wrap = h('div', { class: 'auction-scatter' });
  body.append(chips, wrap, h('p', { class: 'note' }, `Standard games bought with a bid, all seasons. Dollars use a square-root scale.${left ? ` ${left} unscored game${left > 1 ? 's' : ''} left out.` : ''}`));

  let dots = [], labels = [];
  function setFilter(p) {
    filter = p;
    chipEls.forEach(([q, c]) => c.setAttribute('aria-pressed', String(q === p)));
    apply(true);
  }
  function apply(anim) {
    const op = (r) => (!filter || r.player === filter ? 1 : 0.12);
    for (const d of dots) (anim && !reducedMotion() ? gsap.to(d.g, { opacity: op(d.r), duration: 0.35, ease: 'power3.out' }) : gsap.set(d.g, { opacity: op(d.r) }));
    for (const l of labels) (anim && !reducedMotion() ? gsap.to(l.g, { opacity: op(l.r), duration: 0.35 }) : gsap.set(l.g, { opacity: op(l.r) }));
  }

  function draw() {
    const W = Math.max(300, Math.round(wrap.clientWidth || 340));
    const phone = W < 560;
    const H = phone ? 340 : 420;
    const m = { l: 40, r: 14, t: 14, b: 38 };
    const maxBid = Math.max(...scored.map((r) => r.bid), 10);
    const ys = scored.map((r) => r.pts || 0);
    const yMin = Math.min(-5, ...ys), yMax = Math.max(10, ...ys);
    const yLo = Math.floor(yMin / 10) * 10, yHi = Math.ceil(yMax / 10) * 10;
    const sx = (v) => m.l + (Math.sqrt(v) - 1) / (Math.sqrt(maxBid) - 1 || 1) * (W - m.l - m.r) * 0.96 + 6;
    const sy = (v) => m.t + (yHi - v) / (yHi - yLo) * (H - m.t - m.b);
    const svg = h('svg', { class: 'chart auction-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img',
      'aria-label': `Scatter of ${scored.length} games bought with bids: dollars paid against fantasy points.${b0 ? ` Best value: ${b0.n}.` : ''}${f0 ? ` Costliest disappointment: ${f0.n}.` : ''}` });
    // y grid
    for (let v = yLo; v <= yHi; v += 10) {
      svg.append(h('line', { class: v === 0 ? 'auction-zero' : 'gridline', x1: m.l, x2: W - m.r, y1: sy(v), y2: sy(v) }));
      svg.append(h('text', { x: m.l - 6, y: sy(v) + 4, 'text-anchor': 'end' }, String(v)));
    }
    // x ticks
    const ticks = [1, 2, 5, 10, 20, 30, 50, 75, 100].filter((t) => t <= maxBid);
    for (const t of ticks) {
      const x = sx(t);
      svg.append(h('line', { class: 'gridline', x1: x, x2: x, y1: m.t, y2: H - m.b }));
      svg.append(h('text', { x, y: H - m.b + 16, 'text-anchor': 'middle' }, '$' + t));
    }
    svg.append(h('text', { x: W - m.r, y: H - 4, 'text-anchor': 'end', class: 'auction-axis' }, 'Dollars paid'));
    svg.append(h('text', { x: 4, y: m.t - 2, class: 'auction-axis' }, 'Points'));

    dots = [];
    const r0 = phone ? 5 : 6;
    for (const r of [...scored].sort((a, b) => (labelled.has(a) ? 1 : 0) - (labelled.has(b) ? 1 : 0))) {
      const cx = sx(r.bid), cy = sy(r.pts || 0);
      const g = h('g', { class: 'auction-dot' }, [
        h('circle', { cx, cy, r: 12, fill: 'transparent' }),
        h('circle', { cx, cy, r: r0, fill: colorHex(r.player), stroke: '#fff', 'stroke-width': labelled.has(r) ? 2 : 1 }),
      ]);
      bindTip(g, () => gameTip(r.g, [['Owner', pname(r.player)], ['Season', String(r.y)], ['Bid', fmt.money(r.bid)], ['Critic', fmt.score(r.cs)], ['Points', fmt.signed(r.pts || 0)], ['Points per $', fmt.pts(ppd(r), 2)]], r.n));
      svg.append(g);
      dots.push({ g, r });
    }

    // direct labels: try a few spots per label, skip any that would overlap a label already placed
    labels = [];
    const pick = phone ? [...bargains.slice(0, 2), ...flops.slice(0, 2)] : [...bargains, ...flops];
    const placed = [];
    const dotPts = scored.map((r) => [sx(r.bid), sy(r.pts || 0)]);
    const hit = (bx, dx, dy) => dx > bx.x0 - r0 && dx < bx.x1 + r0 && dy > bx.y0 - r0 && dy < bx.y1 + r0;
    const lap = (p, q) => p.x0 < q.x1 + 2 && p.x1 > q.x0 - 2 && p.y0 < q.y1 + 2 && p.y1 > q.y0 - 2;
    for (const r of pick) {
      const x = sx(r.bid), y = sy(r.pts || 0);
      const max = 18;
      const cut = r.n.slice(0, max + 1).replace(/[\s:,&-]+\S*$/, '');
      const name = r.n.length > max ? (cut || r.n.slice(0, max)).replace(/[\s:,&-]+$/, '') + '…' : r.n;
      const text = `${name} ${fmt.money(r.bid)}`;
      const w = text.length * 6.6, hgt = 14;
      const spots = [];
      for (const dy of [0, -16, 16, -30, 30]) for (const side of x < W * 0.55 ? [1, -1] : [-1, 1]) spots.push([side, dy]);
      let best = null;
      for (const [side, dy] of spots) {
        const tx = x + side * 10, ly = y + 4 + dy;
        const bx = { x0: side > 0 ? tx : tx - w, x1: side > 0 ? tx + w : tx, y0: ly - 11, y1: ly + 3 };
        if (bx.x0 < m.l || bx.x1 > W - 2 || bx.y0 < 2 || bx.y1 > H - m.b) continue;
        if (placed.some((q) => lap(bx, q))) continue;
        const dotsHit = dotPts.filter(([dx, dyy]) => !(dx === x && dyy === y) && hit(bx, dx, dyy)).length;
        if (!best || dotsHit < best.dotsHit) best = { side, tx, ly, bx, dotsHit };
        if (dotsHit === 0) break;
      }
      if (!best) continue;
      placed.push(best.bx);
      const kind = bargains.includes(r) ? 'good' : 'bad';
      const g = h('g', { class: `auction-label is-${kind}`, 'aria-hidden': 'true' }, [
        h('line', { x1: x + best.side * (r0 + 1), y1: y, x2: best.tx, y2: best.ly - 4 }),
        h('text', { x: best.tx + best.side * 2, y: best.ly, 'text-anchor': best.side > 0 ? 'start' : 'end' }, text),
      ]);
      svg.append(g);
      labels.push({ g, r });
    }
    wrap.textContent = '';
    wrap.append(svg);
    apply(false);
  }

  draw();
  let tm, lastW = wrap.clientWidth;
  new ResizeObserver(() => {
    clearTimeout(tm);
    tm = setTimeout(() => { if (Math.abs(wrap.clientWidth - lastW) > 4) { lastW = wrap.clientWidth; draw(); } }, 150);
  }).observe(wrap);
}
