import '../../styles/sections/universes.css';
import gsap from 'gsap';
import { YEARS, Y, pubs, color, fmt, esc, h, reducedMotion, season, findings } from '../core.js';

// "What if": the same season scored under another rule, as two table columns joined by lines.
const sum = (rows) => rows.reduce((s, r) => s + (r.pts || 0), 0);
const RULES = [
  { id: 'nocp', label: 'No counter picks', phrase: 'Without counter picks', f: (g) => sum(g.filter((r) => !r.cp)) },
  { id: 'draft', label: 'Draft only', phrase: 'Counting only drafted games', f: (g) => sum(g.filter((r) => r.pick && !r.cp)) },
  { id: 'bids', label: 'Bids only', phrase: 'Counting only games won with a bid', f: (g) => sum(g.filter((r) => !r.pick && !r.cp)) },
  { id: 'best5', label: 'Best 5 games', phrase: "Counting only each player's best five games", f: (g) => sum([...g].sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 5)) },
];

/** Players sorted by a scoring function over their game rows (ties keep the official order). */
const order = (year, f) => pubs(year).map((p) => ({ p, v: f(p.games) })).sort((a, b) => (b.v - a.v) || (a.p.rank - b.p.rank));
const actual = (year) => order(year, sum);

export default function mount(root) {
  root.classList.add('universes');
  let rule = RULES[0];
  let year = season.get();
  let introDone = reducedMotion();
  let tweens = [];
  let G = null; // current geometry and elements

  const chipEls = RULES.map((r) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(r === rule), onclick: () => setRule(r) }, r.label));
  const chips = h('div', { class: 'chips universes-chips', role: 'group', 'aria-label': 'Scoring rule' }, chipEls);
  let sentence = h('ul', { class: 'findings' });
  const chart = h('div', { class: 'universes-chart', role: 'img' });
  const note = h('p', { class: 'note' }, 'Both columns are ordered by the sum of each player\'s current game rows (dropped games do not count), and the left column shows the official totals.');
  const allBody = h('tbody');
  const allHead = h('th', {}, 'Under this rule');
  const allTable = h('table', { class: 'fc-table universes-all' }, [
    h('thead', {}, h('tr', {}, [h('th', {}, 'Season'), h('th', {}, 'Real champion'), allHead])),
    allBody,
  ]);
  root.append(chips, sentence, h('div', { class: 'panel universes-panel' }, chart), note,
    h('h3', { class: 'universes-h3' }, 'Champions under this rule'), allTable);

  const kill = () => { tweens.forEach((t) => t.kill()); tweens = []; };

  function geometry() {
    const W = chart.clientWidth || 358;
    const wide = W >= 700;
    const colW = wide ? 270 : Math.floor((W - 64) / 2);
    return { W, wide, colW, mid: W - 2 * colW, rowH: wide ? 40 : 44, headH: 34 };
  }

  /** Build the chart with the right column in `startMode`: 'actual' (same as left) or 'rule'. */
  function build(startMode) {
    kill();
    const g = geometry();
    const left = actual(year);
    const right = order(year, rule.f);
    const n = left.length;
    const yC = (k) => k * g.rowH + g.rowH / 2;
    const leftIdx = new Map(left.map((x, i) => [x.p.player, i]));
    const rightIdx = new Map(right.map((x, j) => [x.p.player, j]));
    const ruleVal = new Map(right.map((x) => [x.p.player, x.v]));

    chart.replaceChildren();
    chart.style.height = `${g.headH + n * g.rowH}px`;
    chart.classList.toggle('is-wide', g.wide);
    const ruleHead = h('span', { class: 'universes-hc' }, rule.label);
    chart.append(h('div', { class: 'universes-head', style: { gridTemplateColumns: `${g.colW}px ${g.mid}px ${g.colW}px` } }, [
      h('span', { class: 'universes-hc' }, g.wide ? 'Actual finish (official points)' : 'Actual finish'),
      h('span', { class: 'universes-hc universes-hmid' }),
      ruleHead,
    ]));
    for (let k = 0; k < n; k++) chart.append(h('div', { class: `universes-stripe${k % 2 === 0 ? ' is-alt' : ''}`, style: { top: `${g.headH + k * g.rowH}px`, height: `${g.rowH}px` } }));

    const svg = h('svg', { class: 'universes-svg', width: g.mid, height: n * g.rowH, viewBox: `0 0 ${g.mid} ${n * g.rowH}`, 'aria-hidden': 'true', style: { left: `${g.colW}px`, top: `${g.headH}px` } });
    chart.append(svg);

    const els = new Map();
    left.forEach((x, i) => {
      const pl = x.p.player;
      chart.append(h('div', { class: 'universes-row', style: { left: '0px', top: `${g.headH + i * g.rowH}px`, width: `${g.colW}px`, height: `${g.rowH}px` } }, [
        h('span', { class: 'universes-rk' }, String(i + 1)),
        h('span', { class: 'universes-nm' }, [
          h('span', { class: 'pname' }, [h('i', { class: 'pdot', style: { '--c': color(pl) } }), h('span', { class: 'universes-pn' }, pl)]),
          h('span', { class: 'universes-pt' }, fmt.pts(x.p.pts)),
        ]),
      ]));
      const j0 = startMode === 'actual' ? i : rightIdx.get(pl);
      const line = h('line', { x1: 0, y1: yC(i), x2: g.mid, y2: yC(j0), style: { stroke: color(pl) }, class: 'universes-line' });
      svg.append(line);
      const rk = h('span', { class: 'universes-rk' }, String(j0 + 1));
      const pt = h('span', { class: 'universes-pt' });
      const row = h('div', { class: 'universes-row universes-right', style: { left: `${g.colW + g.mid}px`, top: `${g.headH}px`, width: `${g.colW}px`, height: `${g.rowH}px` } }, [
        rk,
        h('span', { class: 'universes-nm' }, [h('span', { class: 'pname' }, [h('i', { class: 'pdot', style: { '--c': color(pl) } }), h('span', { class: 'universes-pn' }, pl)]), pt]),
      ]);
      chart.append(row);
      gsap.set(row, { y: j0 * g.rowH });
      const v0 = startMode === 'actual' ? (x.p.pts || 0) : ruleVal.get(pl);
      pt.textContent = fmt.pts(v0);
      els.set(pl, { line, row, rk, pt, val: { v: v0 }, i });
    });
    G = { g, yC, els, ruleHead, n };
    if (startMode === 'rule') applyRule(false);
  }

  /** Move the right column and the lines to the current rule. */
  function applyRule(animate) {
    if (!G) return;
    kill();
    const { g, yC, els } = G;
    G.ruleHead.textContent = rule.label;
    const right = order(year, rule.f);
    const anim = animate && !reducedMotion();
    right.forEach((x, j) => {
      const e = els.get(x.p.player);
      if (!e) return;
      const changed = e.i !== j;
      e.rk.textContent = String(j + 1);
      e.row.classList.toggle('is-moved', changed);
      const delay = anim ? Math.min(e.i, j) * 0.05 : 0;
      if (anim) {
        tweens.push(
          gsap.to(e.row, { y: j * g.rowH, duration: 0.9, ease: 'power3.out', delay }),
          gsap.to(e.line, { attr: { y2: yC(j) }, opacity: 1, strokeWidth: changed ? 5 : 2, duration: 0.9, ease: 'power3.out', delay }),
          gsap.to(e.val, { v: x.v, duration: 0.9, ease: 'power3.out', delay, onUpdate: () => { e.pt.textContent = fmt.pts(e.val.v); } }),
        );
      } else {
        gsap.set(e.row, { y: j * g.rowH });
        gsap.set(e.line, { attr: { y2: yC(j) }, opacity: 1, strokeWidth: changed ? 5 : 2 });
        e.val.v = x.v;
        e.pt.textContent = fmt.pts(x.v);
      }
    });
    describe(right);
  }

  function describe(right) {
    const fin = !!Y(year).finished;
    const left = actual(year);
    const real = pubs(year)[0];
    const rc = right[0] && right[0].p;
    const B = (x) => `<b>${esc(x)}</b>`;
    const items = [];
    if (real && rc) {
      const pts = `<span class="fig">${fmt.pts(right[0].v, 1)}</span>`;
      const champ = rc.player === real.player
        ? `${B(real.player)} would still ${fin ? 'win' : 'lead'} ${year}, with ${pts} points.`
        : `${B(rc.player)} would ${fin ? 'have won' : 'lead'} ${year} with ${pts} points, not ${B(real.player)}.`;
      const li = new Map(left.map((x, i) => [x.p.player, i + 1]));
      const moved = right.map((x, j) => ({ pl: x.p.player, from: li.get(x.p.player), to: j + 1 })).filter((m) => m.from !== m.to);
      const up = moved.length ? moved.reduce((a, b) => ((b.from - b.to) > (a.from - a.to) ? b : a)) : null;
      const down = moved.length ? moved.reduce((a, b) => ((b.to - b.from) > (a.to - a.from) ? b : a)) : null;
      const climb = up && up.from > up.to ? `${B(up.pl)} climbs from ${fmt.ord(up.from)} to <span class="fig">${fmt.ord(up.to)}</span>.` : null;
      const fall = down && down.to > down.from ? `${B(down.pl)} falls from ${fmt.ord(down.from)} to <span class="fig">${fmt.ord(down.to)}</span>.` : null;
      const count = moved.length ? `<span class="fig">${moved.length}</span> of ${right.length} players change place.` : 'Every player keeps the same place.';
      // A new champion is the headline; otherwise the biggest climb is.
      if (rc.player !== real.player) items.push(champ, climb, fall, count);
      else items.push(climb || champ, climb ? champ : null, fall, count);
      chart.setAttribute('aria-label', `Slopegraph for ${year}: actual finishing order on the left, order under the rule "${rule.label}" on the right. ` + items.filter(Boolean).map((x) => x.replace(/<[^>]+>/g, '')).join(' '));
    }
    const odd = pubs(year).filter((p) => Math.abs(sum(p.games) - (p.pts || 0)) >= 0.5);
    odd.forEach((p) => items.push(`${B(p.player)}'s game rows add up to ${fmt.pts(sum(p.games), 2)}, not the official <span class="fig">${fmt.pts(p.pts, 2)}</span>, so the left column puts ${B(p.player)} ${fmt.ord(left.findIndex((x) => x.p === p) + 1)}.`));
    const f = findings(items);
    sentence.replaceWith(f);
    sentence = f;
  }

  function fillAll() {
    allHead.textContent = rule.label;
    allBody.replaceChildren(...[...YEARS].reverse().map((y) => {
      const real = pubs(y)[0];
      const rc = order(y, rule.f)[0];
      if (!real || !rc) return null;
      const diff = real.player !== rc.p.player;
      const who = (p) => h('span', { class: 'pname' }, [h('i', { class: 'pdot', style: { '--c': color(p) } }), p]);
      return h('tr', { class: diff ? 'universes-diff' : null }, [
        h('td', {}, Y(y).finished ? String(y) : [String(y), h('span', { class: 'universes-sofar' }, 'so far')]),
        h('td', {}, who(real.player)),
        h('td', {}, [
          h('span', { class: 'universes-rc' }, [who(rc.p.player), h('span', { class: 'universes-allpt' }, fmt.pts(rc.v))]),
          diff ? h('span', { class: 'badge gold universes-badge' }, 'Changed') : h('span', { class: 'sr-only' }, 'Same champion'),
        ]),
      ]);
    }));
  }

  function setRule(r) {
    if (r === rule) return;
    rule = r;
    chipEls.forEach((c, i) => c.setAttribute('aria-pressed', String(RULES[i] === rule)));
    fillAll();
    if (introDone) applyRule(true);
    else describe(order(year, rule.f));
  }

  // Motion moment: when the chart scrolls into view, the right column starts as a copy of the
  // actual finish, then the rule is applied and the players swing to their new places.
  function intro() {
    if (introDone) return;
    introDone = true;
    tweens.push(gsap.delayedCall(0.25, () => applyRule(true)));
  }

  season.on((y) => {
    year = y;
    fillAll();
    if (reducedMotion()) build('rule');
    else if (introDone) { build('actual'); tweens.push(gsap.delayedCall(0.15, () => applyRule(true))); }
    else { build('actual'); describe(order(year, rule.f)); }
  });

  if (!introDone) {
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); intro(); }
    }, { threshold: 0.35 });
    io.observe(chart);
  }

  let lastW = chart.clientWidth, rt = 0;
  new ResizeObserver(() => {
    const w = chart.clientWidth;
    if (Math.abs(w - lastW) < 2) return;
    lastW = w;
    clearTimeout(rt);
    rt = setTimeout(() => build(introDone ? 'rule' : 'actual'), 150);
  }).observe(chart);
}
