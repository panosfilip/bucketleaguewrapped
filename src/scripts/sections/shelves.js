import '../../styles/sections/shelves.css';
import gsap from 'gsap';
import { pubs, game, esc, fmt, h, coverHtml, gameTip, bindTip, icon, season, reducedMotion, pname } from '../core.js';

// Shelf geometry (px). Covers rest on a baseline and are moved up by their points, or down for negative points.
const CW = 40;          // cover width on the shelf (also the tap target width)
const CH = 60;          // cover height
const TRAVEL = 68;      // total vertical room for points, split between up and down

// Fantasy Critic standard scoring, used only to say what a dropped game would have scored.
const fcPoints = (cs) => (cs >= 90 ? cs - 70 + (cs - 90) : cs >= 60 ? cs - 70 : -10 + (cs - 60) / 2);

const gname = (r) => {
  const g = game(r.g);
  const n = (r.n || '').trim();
  return !n || n === 'Replaced' ? (g ? g.n : n) : n;
};

export default function mount(root) {
  root.classList.add('shelves');
  const grid = h('div', { class: 'shelves-grid' });
  root.append(h('p', { class: 'shelves-key' }, 'Covers sit higher the more points a game scored. Covers below the line lost points.'), grid);
  let io = null;
  let tweens = [];

  const killAll = () => {
    tweens.forEach((t) => t.kill());
    tweens = [];
    if (io) io.disconnect();
  };

  function render(year) {
    killAll();
    grid.textContent = '';
    const list = pubs(year);

    // One scale for the whole season, so shelves can be compared card to card.
    let maxPos = 1, maxNeg = 1;
    for (const p of list) for (const r of p.games) {
      const v = r.pts || 0;
      if (v > maxPos) maxPos = v;
      if (-v > maxNeg) maxNeg = -v;
    }
    const k = TRAVEL / (maxPos + maxNeg);
    const H = CH + TRAVEL + 8;
    const base = 4 + CH + maxPos * k; // y of the baseline inside the shelf

    const cards = list.map((p) => card(p, year, { k, H, base }));
    cards.forEach((c) => grid.append(c.el));
    // With an odd number of cards, a legend fills the empty half of the last row on wide screens.
    if (cards.length % 2) grid.append(legend());

    // Cards render in their final state. The start state is set only when the animation begins.
    if (reducedMotion()) return;
    io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const c = cards.find((x) => x.el === e.target);
        if (c) play(c);
      }
    }, { rootMargin: '0px 0px -20% 0px' });
    cards.forEach((c) => io.observe(c.el));
  }

  function play(c) {
    const { el, covers, totalEl, total, H } = c;
    const tl = gsap.timeline({
      onComplete: () => finish(c),
      onInterrupt: () => finish(c),
    });
    tweens.push(tl);
    gsap.set(covers.map((x) => x.node), { y: -H, opacity: 0 });
    totalEl.textContent = '0';
    // 1. covers drop onto the baseline one by one
    covers.forEach((x, i) => {
      tl.to(x.node, { y: 0, opacity: 1, duration: 0.38, ease: 'power3.in' }, i * 0.07);
      tl.to(x.node, { y: -3, duration: 0.08, ease: 'power1.out', yoyo: true, repeat: 1 }, i * 0.07 + 0.38);
    });
    // 2. every cover rises or sinks to its points; the total counts up at the same time
    const t2 = covers.length * 0.07 + 0.55;
    covers.forEach((x) => tl.to(x.node, { y: x.y, duration: 0.9, ease: 'expo.out' }, t2));
    const n = { v: 0 };
    tl.to(n, { v: total, duration: 1.1, ease: 'power3.out', onUpdate: () => (totalEl.textContent = String(Math.round(n.v))) }, t2);
  }

  function finish(c) {
    c.covers.forEach((x) => gsap.set(x.node, { y: x.y, opacity: 1 }));
    c.totalEl.textContent = String(Math.round(c.total));
  }

  season.on(render);
}

function card(p, year, geo) {
  const { k, H, base } = geo;
  const std = p.games.filter((r) => !r.cp).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
  const cps = p.games.filter((r) => r.cp).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
  const rows = [...std, ...cps];
  const total = p.pts ?? 0;

  const el = h('article', { class: 'shelves-card', 'aria-label': `${p.name}, ${p.player}` });

  // head: publisher name left, player right
  el.append(h('div', { class: 'shelves-head' }, [
    h('h3', { class: 'shelves-pub' }, p.name),
    h('span', { class: 'shelves-player', html: `Player: ${pname(p.player)}` }),
  ]));

  // thin stat strip
  const stat = (v, l) => h('div', { class: 'shelves-stat' }, [h('b', {}, String(v)), h('span', {}, l)]);
  el.append(h('div', { class: 'shelves-stats' }, [
    stat(fmt.money(p.budget), 'Budget'),
    stat(p.released ?? '--', 'Released'),
    stat(p.expecting ?? '--', 'Expecting'),
  ]));

  // the shelf: a bar chart made of box art
  const best = rows.reduce((a, r) => ((r.pts || 0) > (a?.pts || 0) ? r : a), null);
  const label = `Shelf for ${p.name}: ${rows.length} games, each raised by its fantasy points or sunk below the line for negative points.` +
    (best ? ` Highest: ${gname(best)} with ${fmt.pts(best.pts)} points.` : '');
  // The zone below the baseline only exists when this publisher has a game with negative points.
  const hasNeg = rows.some((r) => (r.pts || 0) < 0);
  const cardH = hasNeg ? H : Math.ceil(base) + 1;
  const rail = h('div', { class: 'shelves-rail', style: { height: `${cardH}px` } });
  if (hasNeg) rail.append(h('div', { class: 'shelves-neg', style: { top: `${Math.round(base)}px` }, 'aria-hidden': 'true' }));
  rail.append(h('div', { class: 'shelves-base', style: { top: `${Math.round(base)}px` }, 'aria-hidden': 'true' }));
  rail.append(h('span', { class: 'shelves-zero', style: { top: `${Math.round(base) - 7}px` }, 'aria-hidden': 'true' }, '0'));
  const covers = rows.map((r) => {
    const pts = r.pts || 0;
    const node = h('span', { class: 'shelves-c', style: { top: `${Math.round(base - CH)}px` }, html: coverHtml(r.g, 96) });
    const btn = h('button', { type: 'button', class: 'shelves-slot', style: { height: `${cardH}px` }, 'aria-label': `${gname(r)}: ${fmt.pts(pts, 2)} points` }, node);
    bindTip(btn, () => gameTip(r.g, [
      r.cp ? ['Type', 'Counter pick'] : null,
      ['Critic', fmt.score(r.cs)],
      ['Points', fmt.signed(pts, 2)],
      r.pick ? ['Draft pick', '#' + r.pick] : r.bid != null ? ['Bid', fmt.money(r.bid)] : null,
      r.cpd && r.cpBy ? ['Counter-picked by', pname(r.cpBy)] : null,
    ], gname(r)));
    rail.append(btn);
    const y = -pts * k;
    gsap.set(node, { y });
    return { node, y };
  });
  el.append(h('div', { class: 'shelves-shelf', role: 'group', 'aria-label': label }, rail));

  // table: Game | Critic | Points
  const tbody = h('tbody');
  for (const r of rows) {
    const nameCell = h('td', { class: 'shelves-name' });
    const inner = h('span', { class: `shelves-name-in${r.cpd && r.cpBy ? ' has-cp' : ''}` });
    if (r.cp) inner.append(h('span', { class: 'badge cpk' }, 'CPK'));
    inner.append(h('span', { class: 'shelves-gn' }, gname(r)));
    nameCell.append(inner);
    if (r.cpd && r.cpBy) {
      const b = h('button', { type: 'button', class: 'shelves-cpby', 'aria-label': `Counter-picked by ${r.cpBy}`, html: icon.person });
      bindTip(b, () => `Counter-picked by ${pname(r.cpBy)}`);
      nameCell.append(b);
    }
    const released = r.cs != null;
    tbody.append(h('tr', { class: r.cp ? 'shelves-cprow' : null }, [
      nameCell,
      h('td', { class: 'n' }, released ? fmt.score(r.cs) : '--'),
      h('td', { class: 'n' }, released || r.pts ? fmt.pts(r.pts || 0, 2) : '0'),
    ]));
  }
  const totalEl = h('div', { class: 'total-box' }, String(Math.round(total)));
  const tfoot = h('tfoot', {}, h('tr', {}, [
    h('td', { colspan: '2', class: 'shelves-total-label' }, 'Total Fantasy Points'),
    h('td', { class: 'shelves-total-cell' }, totalEl),
  ]));
  el.append(h('table', { class: 'fc-table shelves-table' }, [
    h('thead', {}, h('tr', {}, [h('th', {}, 'Game'), h('th', { class: 'n' }, 'Critic'), h('th', { class: 'n' }, 'Points')])),
    tbody, tfoot,
  ]));

  // dropped games
  if (p.former.length) {
    const items = [...p.former].sort((a, b) => String(a.rm || '').localeCompare(String(b.rm || ''))).map((r) => {
      const g = game(r.g);
      const cs = r.cs ?? (g ? g.cs : null);
      const after = cs != null
        ? `Went on to score ${fmt.score(cs)}, which would have been ${fmt.signed(fcPoints(cs))} points.`
        : 'No critic score yet.';
      return h('li', {}, [
        h('b', {}, gname(r)),
        h('span', { class: 'shelves-drop-meta' }, `Dropped ${fmt.date(r.rm)}${r.bid != null ? `, bought for ${fmt.money(r.bid)}` : ''}. ${after}`),
      ]);
    });
    el.append(h('details', { class: 'shelves-drops' }, [
      h('summary', {}, `Dropped games (${p.former.length})`),
      h('ul', {}, items),
    ]));
  }

  return { el, covers, totalEl, total, H: cardH };
}

// Wide screens, odd number of cards: a key that explains the shelf, in the empty grid cell.
function legend() {
  const svg = `<svg viewBox="0 0 220 120" role="img" aria-label="Example shelf: a cover raised high, one raised a little, one on the line and one sunk below it." class="shelves-legend-svg">
    <rect x="0" y="78" width="220" height="42" class="shelves-legend-neg"/>
    <line x1="0" x2="220" y1="78" y2="78" stroke="#fff"/>
    <text x="4" y="74">0</text>
    <rect x="22" y="10" width="28" height="42"/><rect x="62" y="28" width="28" height="42"/>
    <rect x="102" y="36" width="28" height="42"/><rect x="142" y="56" width="28" height="42" class="is-neg"/>
  </svg>`;
  return h('aside', { class: 'panel shelves-legend' }, [
    h('div', { class: 'panel-head' }, 'How to read a shelf'),
    h('div', { class: 'panel-body' }, [
      h('div', { html: svg }),
      h('ul', {}, [
        h('li', {}, 'Each cover is one game on the roster, in roster order.'),
        h('li', {}, 'The higher a cover sits above the line, the more fantasy points it scored.'),
        h('li', {}, 'A cover on the line has no points yet. A cover below it lost points, usually a counter pick.'),
        h('li', {}, 'Tap a cover for its critic score and points. Tap the person icon in a table to see who counter-picked that game.'),
      ]),
    ]),
  ]);
}
