import '../../styles/sections/champions.css';
import gsap from 'gsap';
import { YEARS, Y, pubs, color, fmt, esc, h, icon, reducedMotion, season, onVisible, findings } from '../core.js';

// One row per season: who won, as which publisher, and by how much.
export default function mount(root) {
  root.classList.add('champions');

  const data = [...YEARS].reverse().map((y) => {
    const P = pubs(y);
    const a = P[0] || null;
    const b = P[1] || null;
    return { y, fin: !!Y(y).finished, a, b, margin: a && b ? (a.pts || 0) - (b.pts || 0) : null };
  });

  // Sentence: closest and widest finish among finished seasons.
  const done = data.filter((d) => d.fin && d.margin != null);
  const items = [];
  const B = (s) => `<b>${esc(s)}</b>`;
  const F = (n) => `<span class="fig">${fmt.pts(n, 2)}</span>`;
  if (done.length) {
    const c = done.reduce((m, d) => (d.margin < m.margin ? d : m));
    const w = done.reduce((m, d) => (d.margin > m.margin ? d : m));
    items.push(`${c.y}: ${B(c.a.player)} beat ${B(c.b.player)} by just ${F(c.margin)} points.`);
    if (w !== c) items.push(`${w.y}: ${B(w.a.player)} won by ${F(w.margin)} points, the widest gap.`);
    const titles = {};
    done.forEach((d) => { titles[d.a.player] = (titles[d.a.player] || 0) + 1; });
    const [tp, tn] = Object.entries(titles).sort((a, b) => b[1] - a[1])[0];
    if (tn > 1) items.push(`${B(tp)} has won <span class="fig">${tn}</span> of ${done.length} titles.`);
  }

  const maxM = Math.max(1, ...data.map((d) => d.margin || 0));
  const trs = new Map();
  const bars = [];

  const tbody = h('tbody');
  for (const d of data) {
    if (!d.a) continue;
    const pick = () => {
      season.set(d.y);
      document.getElementById('replay')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    };
    const btn = h('button', { type: 'button', class: 'champions-yr', 'aria-pressed': 'false', 'aria-label': `Show ${d.y} in the replay`, onclick: (e) => { e.stopPropagation(); pick(); } }, String(d.y));
    const mark = d.fin
      ? h('span', { class: 'champions-crown', html: `${icon.crown}<span class="sr-only">Champion</span>` })
      : h('span', { class: 'badge gold champions-live' }, 'in progress');
    const bar = h('span', { class: 'champions-mbar', style: { width: `${((d.margin || 0) / maxM) * 100}%` } });
    if (d.margin != null) bars.push(bar);
    const tr = h('tr', { 'data-y': d.y, onclick: pick }, [
      h('td', { class: 'champions-ycell' }, btn),
      h('td', {}, [
        h('span', { class: 'champions-who' }, [h('i', { class: 'pdot', style: { '--c': color(d.a.player) } }), h('b', {}, d.a.player), mark]),
        h('span', { class: 'champions-sub' }, d.a.name),
      ]),
      h('td', { class: 'champions-pubcol' }, d.a.name),
      h('td', { class: 'n' }, fmt.pts(d.a.pts, 2)),
      h('td', { class: 'n champions-mcell' }, d.margin == null ? '--' : [
        h('span', { class: 'champions-mval' }, fmt.pts(d.margin, 2)),
        h('span', { class: 'champions-mtrack', 'aria-hidden': 'true' }, bar),
      ]),
    ]);
    trs.set(d.y, { tr, btn });
    tbody.append(tr);
  }

  const table = h('table', { class: 'fc-table champions-table' }, [
    h('caption', { class: 'sr-only' }, 'Champion of every season. Select a season to replay it.'),
    h('thead', {}, h('tr', {}, [
      h('th', {}, 'Season'),
      h('th', {}, 'Champion'),
      h('th', { class: 'champions-pubcol' }, 'Publisher'),
      h('th', { class: 'n' }, 'Pts'),
      h('th', { class: 'n' }, 'Margin'),
    ])),
    tbody,
  ]);

  root.append(
    h('h3', { class: 'champions-h' }, 'Champions'),
    items.length ? findings(items) : null,
    table,
    h('p', { class: 'note' }, 'Margin is the gap to second place (the current lead for a season in progress); select a season to replay it.'),
  );

  season.on((y) => {
    for (const [yy, { tr, btn }] of trs) {
      const on = yy === y;
      tr.toggleAttribute('aria-current', on);
      if (on) tr.setAttribute('aria-current', 'true');
      btn.setAttribute('aria-pressed', String(on));
    }
  });

  // Motion: the margin bars grow out of the table one season after another.
  if (!reducedMotion() && bars.length) {
    gsap.set(bars, { scaleX: 0, transformOrigin: '100% 50%' });
    onVisible(table, () => {
      gsap.to(bars, { scaleX: 1, duration: 0.7, ease: 'expo.out', stagger: 0.08, delay: 0.15, clearProps: 'transform' });
    }, '-15% 0px');
  }
}
