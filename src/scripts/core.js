// Shared helpers for every section. Sections import from here and never read the DOM data blob themselves.

export const D = JSON.parse(document.getElementById('lbl-data').textContent);
export const YEARS = D.league.years;
export const ACTIVE_YEAR = D.league.activeYear;

// Fixed player order. A player's colour never changes anywhere on the page.
const ORDER = ['Zaratoth', 'Rhialto', 'Tsukuyomi', 'Flameforth', 'Tsuyomaru', 'pepe90gr', 'Shadowsong'];
export const PLAYERS = [...ORDER.filter((p) => D.league.players.includes(p)), ...D.league.players.filter((p) => !ORDER.includes(p))];
export const color = (player) => `var(--p${PLAYERS.indexOf(player) + 1})`;
const HEX = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9'];
export const colorHex = (player) => HEX[PLAYERS.indexOf(player)] || '#888';

// ---------- data access ----------
export const Y = (year) => D.years[year];
/** Publishers of a season, best rank first. Each: {player,name,rank,projRank,pts,proj,draftPos,budget,avgCritic,released,expecting,prevWinner,games[],former[]} */
export const pubs = (year) => [...Y(year).pubs].sort((a, b) => a.rank - b.rank);
export const pubOf = (year, player) => Y(year).pubs.find((p) => p.player === player) || null;
/** Master game record for a key like "f8af46f4_2023": {n,rd,est,cs,tags,tok,cov,id,hype,peak,proj,adp,pct,pcp,rel,will} */
export const game = (key) => D.games[key] || null;
export const champion = (year) => (Y(year).finished ? pubs(year)[0] : null);

let _picks;
/** Every publisher-game row of every season, flat.
 *  {y, player, pub, rank, active(bool: still on roster), how:'draft'|'bid', game(master record), ...row}
 *  row fields: g,n,cp,pts,cs,ts,rd,est,pick,bid,slot,rel,will,cpd,cpBy,rm,rmn */
export function allPicks() {
  if (_picks) return _picks;
  _picks = [];
  for (const y of YEARS) {
    for (const p of Y(y).pubs) {
      const push = (row, active) => _picks.push({ y, player: p.player, pub: p.name, rank: p.rank, active, how: row.pick ? 'draft' : 'bid', game: game(row.g), ...row });
      p.games.forEach((r) => push(r, true));
      p.former.forEach((r) => push(r, false));
    }
  }
  return _picks;
}

let _cp;
/** Every counter pick with its victim. {y, picker, victim (player or null), g, n, pts (picker's points, usually negative), victimPts, cs, active} */
export function counterPicks() {
  if (_cp) return _cp;
  const all = allPicks();
  _cp = all.filter((r) => r.cp).map((r) => {
    const v = all.find((o) => o.y === r.y && !o.cp && o.g === r.g && o.player !== r.player && o.active) ||
      all.find((o) => o.y === r.y && !o.cp && o.g === r.g && o.player !== r.player);
    return { y: r.y, picker: r.player, victim: v ? v.player : null, g: r.g, n: r.n, pts: r.pts || 0, victimPts: v ? v.pts || 0 : 0, cs: r.cs, active: r.active };
  });
  return _cp;
}

const dayMs = 86400000;
export const dayOfYear = (iso, year) => Math.round((Date.parse(iso.slice(0, 10) + 'T00:00:00Z') - Date.UTC(year, 0, 1)) / dayMs);
/** Scoring events of a season in release order. Points are placed on the game's release date
 *  (the export has no score-change dates). Games that scored but have no date in the season go to 31 Dec.
 *  -> [{day (0..365), date, player, pts, row}] */
export function timeline(year) {
  const ev = [];
  for (const p of Y(year).pubs) {
    for (const row of p.games) {
      if (!row.pts) continue;
      let date = row.rd && +row.rd.slice(0, 4) === year ? row.rd : `${year}-12-31`;
      ev.push({ day: Math.max(0, Math.min(365, dayOfYear(date, year))), date, player: p.player, pts: row.pts, row });
    }
  }
  return ev.sort((a, b) => a.day - b.day);
}

// ---------- formatting ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmt = {
  pts: (n, d = 1) => (n == null ? '--' : (+n).toFixed(d)),
  signed: (n, d = 1) => (n == null ? '--' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d)),
  score: (n) => (n == null ? '--' : Math.round(n)),
  money: (n) => (n == null ? '--' : '$' + n),
  date: (iso) => { if (!iso) return '--'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${+d} ${MONTHS[+m - 1]} ${y}`; },
  dayMonth: (iso) => { if (!iso) return '--'; const [, m, d] = iso.slice(0, 10).split('-'); return `${+d} ${MONTHS[+m - 1]}`; },
  ord: (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'),
  months: MONTHS,
};
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- DOM ----------
/** h('div', {class:'x', onclick: fn, style:{...}}, child | [children] | 'text') */
export function h(tag, attrs = {}, kids = []) {
  const svgTags = /^(svg|g|path|line|rect|circle|text|tspan|polyline|polygon|defs|pattern|clipPath|title|image|use|ellipse|foreignObject)$/;
  const e = svgTags.test(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([a, b]) => (a.startsWith('--') ? e.style.setProperty(a, b) : (e.style[a] = b)));
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of [].concat(kids)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
export const linear = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => matchMedia('(max-width: 759px)').matches;

/** Player name with its colour square, as an HTML string. */
export const pname = (player) => `<span class="pname"><i class="pdot" style="--c:${color(player)}"></i>${esc(player)}</span>`;

// ---------- cover art ----------
const CDN = 'https://d2d2z3qzqjizpf.cloudfront.net/';
/** Remote cover URL for a game key (same image service fantasycritic.games uses), or null when the game has none. */
export function coverUrl(key, w = 160) {
  const g = game(key);
  if (!g || !g.tok || !g.cov) return null;
  const spec = { bucket: 'ggapp', key: `media/games/${g.tok}/${g.cov}`, edits: { toFormat: 'jpg', jpeg: { quality: 78, chromaSubsampling: '4:4:4' }, resize: { width: w, height: Math.round(w * 1.5) } } };
  return CDN + btoa(JSON.stringify(spec));
}
/** <img> HTML for a cover, falling back to a text tile. Always lazy. */
export function coverHtml(key, w = 160, cls = '') {
  const g = game(key);
  const name = esc(g ? g.n : '');
  const url = coverUrl(key, w);
  const fb = `<span class="cover-fallback ${cls}">${name}</span>`;
  if (!url) return fb;
  return `<img class="cover ${cls}" src="${url}" alt="${name} cover" loading="lazy" decoding="async" width="${w}" height="${Math.round(w * 1.5)}" onerror="this.outerHTML=this.dataset.fb" data-fb="${esc(fb)}">`;
}

// ---------- shared tooltip (hover on desktop, tap on phone) ----------
let tipEl, tipOwner;
function ensureTip() {
  if (tipEl) return tipEl;
  tipEl = h('div', { class: 'tip', role: 'status' });
  document.body.append(tipEl);
  document.addEventListener('pointerdown', (e) => { if (tipOwner && !tipOwner.contains(e.target)) hideTip(); }, true);
  addEventListener('scroll', () => hideTip(), { passive: true });
  return tipEl;
}
export function showTip(target, html) {
  const t = ensureTip();
  t.innerHTML = html;
  tipOwner = target;
  t.classList.add('on');
  const r = target.getBoundingClientRect();
  const tw = t.offsetWidth, th = t.offsetHeight;
  let x = clamp(r.left + r.width / 2 - tw / 2, 8, innerWidth - tw - 8);
  let y = r.top - th - 8;
  if (y < 8) y = Math.min(r.bottom + 8, innerHeight - th - 8);
  t.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
export function hideTip() { if (tipEl) tipEl.classList.remove('on'); tipOwner = null; }
/** Attach a tooltip to an element (HTML or SVG). htmlFn is called when shown. Works with mouse, touch and keyboard. */
export function bindTip(node, htmlFn) {
  node.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showTip(node, htmlFn()); });
  node.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); });
  node.addEventListener('click', (e) => { e.stopPropagation(); tipOwner === node ? hideTip() : showTip(node, htmlFn()); });
  node.addEventListener('focus', () => showTip(node, htmlFn()));
  node.addEventListener('blur', hideTip);
  return node;
}
/** Tooltip body for a game: cover, name and a list of [label, value] rows. */
export function gameTip(key, rows = [], title) {
  const g = game(key);
  const dl = rows.filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('');
  return `<div class="gc"><div>${coverHtml(key, 108)}</div><div><div class="gc-name">${esc(title || (g ? g.n : ''))}</div><dl>${dl}</dl></div></div>`;
}

// ---------- global season state (the season picker in the top bar) ----------
const subs = new Set();
let _season = ACTIVE_YEAR;
export const season = {
  get: () => _season,
  set(y) { y = +y; if (y === _season || !YEARS.includes(y)) return; _season = y; subs.forEach((fn) => fn(y)); },
  /** Subscribe; fn is also called once immediately. */
  on(fn) { subs.add(fn); fn(_season); },
};

/** Run fn once, the first time el is near the viewport. */
export function onVisible(el, fn, margin = '200px') {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: margin });
  io.observe(el);
}

// ---------- icons (authored, 16px grid, filled) ----------
export const icon = {
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>',
  restart: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3a5 5 0 1 1-4.6 3H1.6A6.6 6.6 0 1 0 8 1.4V0L4.5 2.3 8 4.6z"/></svg>',
  crown: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5 5 8l3-5 3 5 3.5-3.5-1.2 8H2.7z"/></svg>',
  person: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 6c0-3 2.7-4.5 6-4.5s6 1.5 6 4.5z"/></svg>',
  dice: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h12v12H2zm3 2a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 5 4zm6 0a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 11 4zM8 6.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM5 9.6A1.2 1.2 0 1 0 5 12a1.2 1.2 0 0 0 0-2.4zm6 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" fill-rule="evenodd"/></svg>',
};

// ---------- findings ----------
/** A list of generated facts: one short sentence per item, never a paragraph.
 *  items: HTML strings (falsy ones are skipped). Wrap player/game names in <b> and the key number in
 *  <span class="fig">. Escape data with esc(). The first item renders as a gold bar; pass {plain:true} to
 *  render every item as a bullet. Returns a <ul class="findings">; call again and replaceWith() to update. */
export function findings(items, { plain = false } = {}) {
  return h('ul', { class: 'findings' + (plain ? ' plain' : '') }, items.filter(Boolean).map((html) => h('li', { html })));
}
