import '../../styles/sections/log.css';
import gsap from 'gsap';
import { YEARS, Y, PLAYERS, season, h, pname, fmt, isPhone, reducedMotion, dayOfYear } from '../core.js';

const WEEKS = 53;
const page = () => (isPhone() ? 15 : 60);
// Action types grouped into the labels a player would use. Unknown types fall into Admin.
const GROUPS = [
  { k: 'draft', t: 'Draft', test: (a) => /game drafted/i.test(a) },
  { k: 'pickup', t: 'Pickup', test: (a) => /^pickup successful/i.test(a) },
  { k: 'failed', t: 'Failed bid', test: (a) => /failed/i.test(a) },
  { k: 'drop', t: 'Drop', test: (a) => /^drop/i.test(a) },
  { k: 'cp', t: 'Counter pick', test: (a) => /counter ?pick/i.test(a) },
];
const ORDER = ['draft', 'pickup', 'failed', 'drop', 'cp', 'admin'];
const ADMIN = { k: 'admin', t: 'Admin' };
const groupOf = (type) => {
  const cp = GROUPS.find((g) => g.k === 'cp');
  if (cp.test(type)) return cp;
  return GROUPS.find((g) => g.test(type)) || ADMIN;
};
// Single-hue sequential scale on gold: more actions = brighter.
const RAMP = ['#4a3518', '#6e4d1f', '#956a29', '#c08834', '#e4ac55'];
const EMPTY = '#262626';
const weekStart = (y, w) => new Date(Date.UTC(y, 0, 1 + w * 7)).toISOString().slice(0, 10);

export default function mount(root) {
  root.classList.add('log');
  const ALL = [];
  for (const y of YEARS) {
    for (const a of Y(y).actions || []) {
      const [ts, player, pub, type, desc, mgr] = a;
      const g = groupOf(type || '');
      ALL.push({ y, ts, player, pub, type, desc: desc || '', mgr, g: g.k, gt: g.t, w: Math.max(0, Math.min(WEEKS - 1, Math.floor(dayOfYear(ts, y) / 7))), low: (desc || '').toLowerCase() });
    }
  }
  ALL.sort((a, b) => (b.ts > a.ts ? 1 : b.ts < a.ts ? -1 : 0));
  const groupsPresent = ORDER.filter((k) => ALL.some((a) => a.g === k)).map((k) => ({ k, t: (GROUPS.find((g) => g.k === k) || { t: 'Admin' }).t }));
  const playersPresent = PLAYERS.filter((p) => ALL.some((a) => a.player === p));

  const st = { season: season.get(), group: 'all', player: 'all', q: '', week: null, limit: page() };

  // ----- controls -----
  const seasonChips = h('div', { class: 'chips scroll log-chips', role: 'group', 'aria-label': 'Season' });
  const seasonBtns = [...YEARS.map((y) => ({ v: y, t: String(y) })), { v: 'all', t: 'All' }].map((o) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, o.t);
    b.addEventListener('click', () => { st.season = o.v; st.week = null; st.limit = page(); update(true); });
    seasonChips.append(b);
    return { o, b };
  });
  const typeChips = h('div', { class: 'chips scroll log-chips', role: 'group', 'aria-label': 'Action type' });
  const typeBtns = [{ k: 'all', t: 'All types' }, ...groupsPresent].map((o) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, o.k === 'all' ? o.t : [h('i', { class: `log-key log-g-${o.k}`, 'aria-hidden': 'true' }), o.t]);
    b.addEventListener('click', () => { st.group = o.k; st.week = null; st.limit = page(); update(false); });
    typeChips.append(b);
    return { o, b };
  });
  const sel = h('select', { class: 'plain log-select', 'aria-label': 'Player' }, [h('option', { value: 'all' }, 'All players'), ...playersPresent.map((p) => h('option', { value: p }, p))]);
  sel.addEventListener('change', () => { st.player = sel.value; st.limit = page(); update(false); });
  const search = h('input', { type: 'search', class: 'log-search', placeholder: 'Search the log', 'aria-label': 'Search action descriptions', autocomplete: 'off' });
  let qt;
  search.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { st.q = search.value.trim().toLowerCase(); st.limit = page(); update(false); }, 160); });

  const stripWrap = h('div', { class: 'log-strip' });
  const stripHead = h('div', { class: 'log-striphead' });
  const weekBar = h('div', { class: 'log-weekbar' });
  const summary = h('p', { class: 'log-summary', 'aria-live': 'polite' });
  const tbody = h('tbody');
  const table = h('table', { class: 'fc-table log-table' }, [
    h('thead', {}, h('tr', {}, [h('th', {}, 'Date'), h('th', {}, 'Player'), h('th', {}, 'Type'), h('th', {}, 'Description')])), tbody,
  ]);
  const more = h('button', { type: 'button', class: 'btn ghost log-more' }, 'Show more');
  more.addEventListener('click', () => { st.limit += page(); renderTable(); });

  root.append(h('div', { class: 'panel log-panel' }, [
    h('div', { class: 'panel-head' }, [h('span', {}, 'League log'), h('span', { class: 'log-total' }, `${ALL.length} actions`)]),
    h('div', { class: 'panel-body log-body' }, [
      seasonChips, typeChips,
      h('div', { class: 'log-row' }, [sel, search]),
      stripHead, stripWrap, weekBar,
    ]),
    h('div', { class: 'log-tablewrap' }, table),
    h('div', { class: 'panel-body log-foot' }, [summary, more]),
  ]));

  // ----- filtering -----
  const base = () => ALL.filter((a) => (st.season === 'all' || a.y === st.season) && (st.group === 'all' || a.g === st.group) &&
    (st.player === 'all' || a.player === st.player) && (!st.q || a.low.includes(st.q) || (a.player || '').toLowerCase().includes(st.q)));
  const withWeek = (rows) => (st.week ? rows.filter((a) => a.y === st.week.y && a.w === st.week.w) : rows);

  let revealed = false, stripTween = null, rows = [];
  function update(animateStrip) {
    seasonBtns.forEach(({ o, b }) => b.setAttribute('aria-pressed', String(o.v === st.season)));
    typeBtns.forEach(({ o, b }) => b.setAttribute('aria-pressed', String(o.k === st.group)));
    rows = base();
    renderStrip(animateStrip && revealed);
    renderTable();
  }

  // ----- activity strip -----
  let geom = null;
  function renderStrip(animate) {
    if (stripTween) { stripTween.progress(1).kill(); stripTween = null; }
    const phone = isPhone();
    const W = Math.max(280, stripWrap.clientWidth || root.clientWidth || 340);
    let lanes;
    if (st.season === 'all') lanes = YEARS.map((y) => ({ key: String(y), label: String(y), y, test: (a) => a.y === y }));
    else if (phone) lanes = [{ key: 'league', label: '', y: st.season, test: () => true }];
    else {
      const ps = PLAYERS.filter((p) => Y(st.season).pubs.some((q) => q.player === p));
      lanes = ps.map((p) => ({ key: p, label: p, player: p, y: st.season, test: (a) => a.player === p }));
      const others = rows.filter((a) => !ps.includes(a.player));
      if (others.length) lanes.push({ key: 'other', label: 'Other', y: st.season, test: (a) => !ps.includes(a.player) });
    }
    const labelW = lanes.length === 1 && !lanes[0].label ? 0 : st.season === 'all' ? 40 : 104;
    const gap = W - labelW > 600 ? 2 : 1;
    const cw = (W - labelW) / WEEKS;
    const ch = lanes.length === 1 ? 40 : Math.max(phone ? 14 : 12, Math.min(22, cw));
    const top = 0, axisH = 18;
    const H = top + lanes.length * ch + axisH;
    const counts = lanes.map((ln) => { const c = new Array(WEEKS).fill(0); rows.forEach((a) => { if (a.y === ln.y && ln.test(a)) c[a.w]++; }); return c; });
    const max = Math.max(1, ...counts.flat());
    const shade = (n) => (n ? RAMP[Math.min(RAMP.length - 1, Math.floor(((n - 1) / max) * RAMP.length))] : EMPTY);

    const svg = h('svg', { class: 'log-svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, tabindex: '0', role: 'img' });
    const g = h('g');
    lanes.forEach((ln, li) => {
      if (labelW) {
        const ty = top + li * ch + ch / 2 + 4;
        if (ln.player) {
          svg.append(h('rect', { x: 0, y: ty - 9, width: 9, height: 9, fill: `var(--p${PLAYERS.indexOf(ln.player) + 1})` }));
          svg.append(h('text', { x: 14, y: ty, class: 'log-lane' }, ln.label.length > 12 ? ln.label.slice(0, 11) + '…' : ln.label));
        } else svg.append(h('text', { x: 0, y: ty, class: 'log-lane' }, ln.label));
      }
      for (let w = 0; w < WEEKS; w++) {
        g.append(h('rect', { x: (labelW + w * cw).toFixed(2), y: (top + li * ch).toFixed(2), width: Math.max(1, cw - gap).toFixed(2), height: Math.max(1, ch - gap).toFixed(2), fill: shade(counts[li][w]), 'data-w': w }));
      }
    });
    svg.append(g);
    // month ticks
    const yRef = st.season === 'all' ? 2001 : st.season;
    for (let m = 0; m < 12; m += phone ? 3 : 1) {
      const d = dayOfYear(`${yRef}-${String(m + 1).padStart(2, '0')}-01`, yRef);
      svg.append(h('text', { x: (labelW + (d / 7) * cw).toFixed(1), y: top + lanes.length * ch + 13, class: 'log-tick' }, fmt.months[m]));
    }
    // selected week outline: one persistent rect, moved by drawSel() so scrubbing never rebuilds the SVG
    selRect = h('rect', { class: 'log-sel', fill: 'none', stroke: '#fff', 'stroke-width': 2, 'pointer-events': 'none' });
    svg.append(selRect);
    // summary for screen readers
    const busiest = (() => {
      const lc = new Map();
      rows.forEach((a) => { const k = a.y + ':' + a.w; lc.set(k, (lc.get(k) || 0) + 1); });
      let b = null; lc.forEach((n, k) => { if (!b || n > b.n) b = { n, k }; });
      return b;
    })();
    const scope = st.season === 'all' ? 'all seasons' : String(st.season);
    let label = `Actions per week, ${scope}.`;
    if (busiest) { const [by, bw] = busiest.k.split(':').map(Number); label += ` Busiest week: week of ${fmt.date(weekStart(by, bw))}, ${busiest.n} actions.`; }
    svg.setAttribute('aria-label', label + ' Use the arrow keys to pick a week, Escape to clear.');
    stripHead.textContent = '';
    stripHead.append(h('span', {}, st.season === 'all' ? 'Actions per week, one row per season' : phone ? `Actions per week in ${st.season}, whole league` : `Actions per week in ${st.season}, one row per player`),
      h('span', { class: 'log-scale', 'aria-hidden': 'true' }, [h('span', {}, 'fewer'), ...[EMPTY, ...RAMP].map((c) => h('i', { style: { background: c } })), h('span', {}, 'more')]));
    stripWrap.textContent = '';
    stripWrap.append(svg);
    geom = { labelW, cw, ch, top, lanes };
    drawSel();

    svg.addEventListener('pointerdown', (e) => { pick(e, true); svg.setPointerCapture?.(e.pointerId); });
    svg.addEventListener('pointermove', (e) => { if (e.buttons && e.pointerType !== 'mouse') pick(e, false); });
    svg.addEventListener('keydown', onKey);

    // Squares render fully visible; fill() sets them to 0 only when the animation starts.
    if (revealed && animate && !reducedMotion()) fill(g);
    svgG = g;
  }
  let svgG = null, selRect = null;
  function drawSel() {
    if (!selRect || !geom) return;
    const li = st.week && st.season === 'all' ? geom.lanes.findIndex((l) => l.y === st.week.y) : 0;
    if (!st.week || li < 0) { selRect.setAttribute('visibility', 'hidden'); return; }
    const all = st.season === 'all';
    selRect.setAttribute('visibility', 'visible');
    selRect.setAttribute('x', (geom.labelW + st.week.w * geom.cw - 1).toFixed(2));
    selRect.setAttribute('y', (all ? geom.top + li * geom.ch : geom.top) - 1);
    selRect.setAttribute('width', (geom.cw + 1).toFixed(2));
    selRect.setAttribute('height', (all ? geom.ch : geom.lanes.length * geom.ch) + 1);
  }
  function fill(g) {
    const cells = [...g.children];
    stripTween = gsap.fromTo(cells, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power3.out', stagger: (i, el) => +el.getAttribute('data-w') * 0.02, clearProps: 'opacity' });
  }

  let lastPick = null;
  function pick(e, isDown) {
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const w = Math.floor((x - geom.labelW) / geom.cw);
    if (w < 0 || w >= WEEKS) return;
    const li = Math.max(0, Math.min(geom.lanes.length - 1, Math.floor((y - geom.top) / geom.ch)));
    const wy = st.season === 'all' ? geom.lanes[li].y : st.season;
    const same = st.week && st.week.w === w && st.week.y === wy;
    if (isDown && same) { st.week = null; lastPick = null; }
    else { if (!isDown && lastPick === wy + ':' + w) return; st.week = { y: wy, w }; lastPick = wy + ':' + w; }
    st.limit = page();
    drawSel();
    renderTable();
  }
  function onKey(e) {
    if (e.key === 'Escape') { if (!st.week) return; st.week = null; }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const d = e.key === 'ArrowRight' ? 1 : -1;
      const y = st.week ? st.week.y : st.season === 'all' ? YEARS[YEARS.length - 1] : st.season;
      const w = st.week ? Math.max(0, Math.min(WEEKS - 1, st.week.w + d)) : d > 0 ? 0 : WEEKS - 1;
      st.week = { y, w };
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.season === 'all' && st.week) {
      const i = YEARS.indexOf(st.week.y) + (e.key === 'ArrowDown' ? 1 : -1);
      if (i < 0 || i >= YEARS.length) return;
      st.week = { y: YEARS[i], w: st.week.w };
    } else return;
    e.preventDefault();
    st.limit = page();
    drawSel();
    renderTable();
  }

  // ----- table -----
  function renderTable() {
    const list = withWeek(rows);
    const shown = list.slice(0, st.limit);
    tbody.textContent = '';
    const frag = document.createDocumentFragment();
    for (const a of shown) {
      frag.append(h('tr', { class: `log-r log-r-${a.g}` }, [
        h('td', { class: 'log-date num' }, st.season === 'all' ? fmt.date(a.ts) : fmt.dayMonth(a.ts)),
        h('td', { class: 'log-pl', html: a.player ? pname(a.player) : '--' }),
        h('td', { class: 'log-ty' }, h('span', { class: `badge log-b log-g-${a.g}`, title: a.type }, a.gt)),
        h('td', { class: 'log-desc' }, a.desc),
      ]));
    }
    tbody.append(frag);
    if (!shown.length) tbody.append(h('tr', {}, h('td', { colspan: 4, class: 'log-emptyrow' }, 'No actions match these filters.')));
    more.hidden = list.length <= shown.length;
    more.textContent = `Show more (${list.length - shown.length} left)`;
    summary.textContent = `Showing ${shown.length} of ${list.length} actions` + (st.season === 'all' ? ' across all seasons' : ` in ${st.season}`) + '.';
    weekBar.textContent = '';
    if (st.week) {
      const clear = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true' }, `Week of ${fmt.date(weekStart(st.week.y, st.week.w))}, ${list.length} ${list.length === 1 ? 'action' : 'actions'}. Clear`);
      clear.addEventListener('click', () => { st.week = null; drawSel(); renderTable(); });
      weekBar.append(clear);
    } else weekBar.append(h('span', { class: 'log-hint' }, 'Tap a week to see only its actions.'));
  }

  // The top-bar season picker drives this log too.
  season.on((y) => { st.season = y; st.week = null; st.limit = page(); update(true); });

  // ----- motion: the strip fills week by week when it scrolls into view -----
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    revealed = true;
    if (svgG && !reducedMotion()) fill(svgG);
  }, { rootMargin: '0px 0px -20% 0px' });
  io.observe(stripWrap);

  let rt, lastW = stripWrap.clientWidth;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (stripWrap.clientWidth !== lastW) { lastW = stripWrap.clientWidth; renderStrip(false); } }, 150);
  });
}
