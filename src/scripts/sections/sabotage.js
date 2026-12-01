import '../../styles/sections/sabotage.css';
import gsap from 'gsap';
import { PLAYERS, YEARS, Y, allPicks, counterPicks, color, pname, esc, fmt, h, icon, reducedMotion, findings } from '../core.js';

// Sequential single-hue red for "how many times". Low = dark red on the dark panel, high = full red.
const LO = [58, 30, 30], HI = [196, 40, 40];
const heat = (n, max) => {
  if (!n) return '';
  const t = max <= 1 ? 1 : 0.15 + 0.85 * ((n - 1) / (max - 1));
  const c = LO.map((a, i) => Math.round(a + (HI[i] - a) * t));
  return `rgb(${c.join(',')})`;
};
const and = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const CODES = { Tsukuyomi: 'Tsk', Tsuyomaru: 'Tsy' };
const short = (p) => CODES[p] || p.slice(0, 3);

export default function mount(root) {
  root.classList.add('sabotage');

  // ----- data -----
  const rows = allPicks();
  const cps = counterPicks().map((c) => {
    const r = rows.find((o) => o.cp && o.y === c.y && o.player === c.picker && o.g === c.g);
    return { ...c, ts: r ? r.ts : null };
  });
  const placed = cps.filter((c) => c.victim && PLAYERS.includes(c.victim) && PLAYERS.includes(c.picker));
  const unplaced = cps.length - placed.length;
  const players = PLAYERS.filter((p) => cps.some((c) => c.picker === p || c.victim === p));

  const cell = {};
  const key = (a, b) => a + '|' + b;
  for (const c of placed) {
    const o = (cell[key(c.picker, c.victim)] ||= { n: 0, pts: 0, list: [] });
    o.n++; o.pts += c.pts; o.list.push(c);
  }
  const maxN = Math.max(1, ...Object.values(cell).map((o) => o.n));
  const made = (p) => placed.filter((c) => c.picker === p);
  const received = (p) => placed.filter((c) => c.victim === p);
  const sum = (xs) => xs.reduce((s, c) => s + c.pts, 0);

  // ----- generated findings (one short sentence each) -----
  const B = (x) => `<b>${esc(x)}</b>`;
  const F = (x) => `<span class="fig">${esc(x)}</span>`;
  const items = [];
  if (cps.length) {
    const lost = cps.filter((c) => c.pts < 0).reduce((s, c) => s + c.pts, 0);
    const won = cps.filter((c) => c.pts > 0).reduce((s, c) => s + c.pts, 0);
    items.push(`Counter picks that backfired cost their pickers ${F(fmt.pts(-lost))} points in all.`);
    items.push(`The ones that worked earned ${F(fmt.pts(won))}, a net of ${F(fmt.signed(won + lost))}.`);
  }
  const recv = players.map((p) => [p, received(p).length]).sort((a, b) => b[1] - a[1]);
  if (recv.length && recv[0][1]) {
    const top = recv.filter((r) => r[1] === recv[0][1]).map((r) => B(r[0]));
    items.push(`${and(top)} ${top.length > 1 ? 'have' : 'has'} been counter-picked the most: ${F(recv[0][1])} times.`);
  }
  const pairs = Object.entries(cell).sort((a, b) => b[1].n - a[1].n);
  if (pairs.length) {
    const topPairs = pairs.filter((p) => p[1].n === pairs[0][1].n).map(([k]) => k.split('|'));
    items.push(`${and(topPairs.map(([a, b]) => `${B(a)} on ${B(b)}`))} ${topPairs.length > 1 ? 'are the most frequent pairings' : 'is the most frequent pairing'}: ${F(pairs[0][1].n)} counter picks${topPairs.length > 1 ? ' each' : ''}.`);
  }
  if (cps.length) {
    // every superlative names all tied entries; records from an unfinished season say so
    const live = (y) => !Y(y).finished;
    const entry = (c) => `${B(c.picker)} on ${B(c.n)} (${live(c.y) ? `${c.y} still in progress` : c.y})`;
    const record = (label, list) => {
      const soFar = list.some((c) => live(c.y)) ? ' so far' : '';
      return `${label}${soFar}: ${and(list.map(entry))}, ${F(fmt.signed(list[0].pts))} points${list.length > 1 ? ' each' : ''}.`;
    };
    const lo = Math.min(...cps.map((c) => c.pts)), hi = Math.max(...cps.map((c) => c.pts));
    const same = (a, b) => Math.abs(a - b) < 0.005;
    if (lo < 0) items.push(record('Costliest', cps.filter((c) => same(c.pts, lo))));
    if (hi > 0) items.push(record('Best', cps.filter((c) => same(c.pts, hi))));
  }
  root.append(findings(items));

  // ----- matrix -----
  const status = h('p', { class: 'sabotage-status', 'aria-live': 'polite' });
  const replay = h('button', { type: 'button', class: 'btn ghost sabotage-replay', html: `${icon.restart}<span>Replay</span>` });
  const table = h('table', { class: 'fc-table sabotage-matrix' });
  const nameTh = (p, scope) => h('th', { scope, class: 'sabotage-ph' }, h('span', { class: 'pname' }, [
    h('i', { class: 'pdot', style: { '--c': color(p) } }),
    h('span', { class: 'sabotage-full' }, p),
    h('span', { class: 'sabotage-short', 'aria-hidden': 'true' }, short(p)),
  ]));
  table.append(h('thead', {}, h('tr', {}, [
    h('th', { class: 'sabotage-corner', scope: 'col' }, [h('span', { class: 'sabotage-full' }, 'Picker / victim'), h('span', { class: 'sabotage-short' }, 'P / V')]),
    ...players.map((p) => nameTh(p, 'col')),
    h('th', { class: 'sabotage-tot', scope: 'col' }, 'Made'),
  ])));

  const cellEls = {};       // key -> {btn, count, pts, td}
  const madeEls = {}, recvEls = {};
  const tbody = h('tbody');
  const totalBox = (label, onTap) => {
    const count = h('b', { class: 'sabotage-n' }, '0');
    const pts = h('small', {}, '');
    const btn = h('button', { type: 'button', class: 'sabotage-btn', 'aria-label': label, onclick: onTap }, [count, pts]);
    return { btn, count, pts };
  };
  for (const a of players) {
    const tr = h('tr', {}, nameTh(a, 'row'));
    for (const b of players) {
      if (a === b) { tr.append(h('td', { class: 'sabotage-diag', 'aria-label': 'Same player' })); continue; }
      const o = cell[key(a, b)];
      const td = h('td', { class: 'sabotage-cell' });
      if (o) {
        const el = totalBox(`${a} counter-picked ${b} ${o.n} times, ${fmt.signed(o.pts)} points`, () => show(`${a} counter-picked ${b}`, o.list, el.btn));
        td.append(el.btn);
        cellEls[key(a, b)] = { ...el, td };
      } else td.append(h('span', { class: 'sabotage-zero' }, ''));
      tr.append(td);
    }
    const mine = made(a);
    const tot = totalBox(`${a} made ${mine.length} counter picks, ${fmt.signed(sum(mine))} points`, () => show(`Counter picks made by ${a}`, mine, tot.btn));
    madeEls[a] = tot;
    tr.append(h('td', { class: 'sabotage-tot' }, tot.btn));
    tbody.append(tr);
  }
  const recvRow = h('tr', { class: 'sabotage-recv' }, h('th', { scope: 'row' }, [h('span', { class: 'sabotage-full' }, 'Received'), h('span', { class: 'sabotage-short' }, "Rec'd")]));
  for (const b of players) {
    const theirs = received(b);
    const tot = totalBox(`${b} received ${theirs.length} counter picks`, () => show(`Counter picks against ${b}`, theirs, tot.btn));
    recvEls[b] = tot;
    recvRow.append(h('td', { class: 'sabotage-tot' }, tot.btn));
  }
  const grand = h('td', { class: 'sabotage-tot sabotage-grand' }, h('b', { class: 'sabotage-n' }, '0'));
  recvRow.append(grand);
  tbody.append(recvRow);
  table.append(tbody);

  const legend = h('ul', { class: 'legend sabotage-legend' }, players.map((p) => h('li', { html: `<i class="pdot" style="--c:${color(p)}"></i><b>${esc(short(p))}</b> ${esc(p)}` })));
  const detail = h('div', { class: 'sabotage-detail', 'aria-live': 'polite' });

  const left = h('div', { class: 'sabotage-main' });
  const layout = h('div', { class: 'sabotage-layout' }, left);
  root.append(layout);
  left.append(
    h('div', { class: 'sabotage-bar' }, [status, replay]),
    h('div', { class: 'sabotage-wrap' }, table),
    legend,
    h('p', { class: 'note' }, `Rows made the counter pick; columns were counter-picked. Small number: picker's net points.` +
      (unplaced ? ` ${unplaced} pick${unplaced > 1 ? 's' : ''} with no known victim ${unplaced > 1 ? 'are' : 'is'} left out of the grid.` : '')),
    detail,
  );

  // ----- did it pay? (all counter picks, including the ones without a known victim) -----
  const payRows = players.map((p) => {
    const xs = cps.filter((c) => c.picker === p);
    if (!xs.length) return null;
    const tot = sum(xs);
    const best = xs.reduce((a, c) => (c.pts > a.pts ? c : a));
    const worst = xs.reduce((a, c) => (c.pts < a.pts ? c : a));
    return { p, n: xs.length, tot, avg: tot / xs.length, best, worst };
  }).filter(Boolean).sort((a, b) => b.tot - a.tot);
  const cls = (v) => (v > 0 ? 'n pos' : v < 0 ? 'n neg' : 'n');
  layout.append(h('div', { class: 'panel sabotage-pay' }, [
    h('div', { class: 'panel-head' }, 'Did it pay?'),
    h('table', { class: 'fc-table sabotage-paytable' }, [
      h('thead', {}, h('tr', {}, [h('th', {}, 'Player'), h('th', { class: 'n' }, 'Made'),
        h('th', { class: 'n' }, [h('span', { class: 'sabotage-full' }, 'Points'), h('span', { class: 'sabotage-short' }, 'Pts')]),
        h('th', { class: 'n' }, [h('span', { class: 'sabotage-full' }, 'Average'), h('span', { class: 'sabotage-short' }, 'Avg')]),
        h('th', { class: 'n' }, 'Best'), h('th', { class: 'n' }, 'Worst')])),
      h('tbody', {}, payRows.map((r) => h('tr', {}, [
        h('td', {}, h('span', { class: 'pname' }, [h('i', { class: 'pdot', style: { '--c': color(r.p) } }), h('span', { class: 'sabotage-full' }, r.p), h('span', { class: 'sabotage-short', title: r.p }, short(r.p))])),
        h('td', { class: 'n' }, String(r.n)),
        h('td', { class: cls(r.tot) }, fmt.signed(r.tot)),
        h('td', { class: cls(r.avg) }, fmt.signed(r.avg)),
        h('td', { class: cls(r.best.pts), title: `${r.best.n} (${r.best.y})` }, fmt.signed(r.best.pts)),
        h('td', { class: cls(r.worst.pts), title: `${r.worst.n} (${r.worst.y})` }, fmt.signed(r.worst.pts)),
      ]))),
    ]),
  ]));

  let active = null;
  function show(title, list, btn) {
    if (active) active.setAttribute('aria-pressed', 'false');
    if (active === btn) { active = null; detail.textContent = ''; return; }
    active = btn;
    btn.setAttribute('aria-pressed', 'true');
    const sorted = [...list].sort((x, y) => x.y - y.y || String(x.ts).localeCompare(String(y.ts)));
    detail.textContent = '';
    detail.append(h('div', { class: 'panel' }, [
      h('div', { class: 'panel-head' }, [h('span', {}, title), h('span', {}, `${list.length} pick${list.length === 1 ? '' : 's'}, ${fmt.signed(sum(list))} points`)]),
      h('div', { class: 'table-scroll' }, h('table', { class: 'fc-table' }, [
        h('thead', {}, h('tr', {}, [h('th', {}, 'Season'), h('th', {}, 'Game'), h('th', {}, 'Picker'), h('th', { class: 'n' }, 'Critic'), h('th', { class: 'n' }, 'Points')])),
        h('tbody', {}, sorted.map((c) => h('tr', {}, [
          h('td', {}, String(c.y)),
          h('td', {}, c.n),
          h('td', { html: pname(c.picker) }),
          h('td', { class: 'n' }, fmt.score(c.cs)),
          h('td', { class: 'n' }, fmt.signed(c.pts)),
        ]))),
      ])),
    ]));
  }

  // ----- static / animated state -----
  function setCell(el, n, pts, bg = true) {
    el.count.textContent = String(n);
    el.pts.textContent = n ? fmt.signed(pts) : '';
    if (bg && el.td) el.td.style.backgroundColor = heat(n, maxN);
  }
  function final() {
    for (const [k, el] of Object.entries(cellEls)) setCell(el, cell[k].n, cell[k].pts);
    for (const p of players) {
      setCell(madeEls[p], made(p).length, sum(made(p)), false);
      setCell(recvEls[p], received(p).length, sum(received(p)), false);
    }
    grand.firstChild.textContent = String(placed.length);
    status.textContent = `${placed.length} counter picks, ${YEARS[0]} to ${YEARS[YEARS.length - 1]}.`;
  }
  function zero() {
    for (const el of Object.values(cellEls)) setCell(el, 0, 0);
    for (const p of players) { setCell(madeEls[p], 0, 0, false); setCell(recvEls[p], 0, 0, false); }
    grand.firstChild.textContent = '0';
  }

  let tl = null;
  function play() {
    if (tl) tl.kill();
    zero();
    const seq = [...placed].sort((a, b) => a.y - b.y || String(a.ts).localeCompare(String(b.ts)));
    const step = Math.min(0.09, 3.6 / Math.max(1, seq.length));
    const run = {}, runMade = {}, runRecv = {};
    let total = 0;
    tl = gsap.timeline({ onComplete: final, onInterrupt: final });
    seq.forEach((c, i) => {
      const k = key(c.picker, c.victim);
      const el = cellEls[k];
      const t = 0.2 + i * step;
      tl.call(() => {
        const r = (run[k] ||= { n: 0, pts: 0 }); r.n++; r.pts += c.pts;
        const m = (runMade[c.picker] ||= { n: 0, pts: 0 }); m.n++; m.pts += c.pts;
        const v = (runRecv[c.victim] ||= { n: 0, pts: 0 }); v.n++; v.pts += c.pts;
        setCell(el, r.n, r.pts);
        setCell(madeEls[c.picker], m.n, m.pts, false);
        setCell(recvEls[c.victim], v.n, v.pts, false);
        grand.firstChild.textContent = String(++total);
        status.textContent = `${c.y}: ${c.picker} counter-picks ${c.victim} (${c.n}).`;
      }, null, t);
      tl.fromTo(el.btn, { scale: 1.45 }, { scale: 1, duration: 0.35, ease: 'expo.out', immediateRender: false }, t);
    });
    tl.call(() => {}, null, 0.2 + seq.length * step + 0.3);
  }
  replay.addEventListener('click', () => (reducedMotion() ? final() : play()));

  // The grid renders its final counts at mount; play() resets to zero only when the replay begins.
  final();
  if (reducedMotion()) return;
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    play();
  }, { threshold: 0.35 });
  io.observe(table);
}
