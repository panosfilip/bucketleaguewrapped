import '../../styles/sections/rules.css';
import gsap from 'gsap';
import { YEARS, Y, h, esc, fmt, reducedMotion, findings } from '../core.js';

// Readable labels for the settings Fantasy Critic exports. Unknown keys get a label made from the key.
const LABELS = {
  standardGames: 'Standard games',
  counterPicks: 'Counter picks',
  pickupSystem: 'Pickup system',
  scoringSystem: 'Scoring',
  tradingSystem: 'Trades',
  tiebreakSystem: 'Tiebreak',
  releaseSystem: 'Release system',
  ineligibleGameSystem: 'Ineligible games',
  counterPickDeadline: 'Counter pick deadline',
  minimumBidAmount: 'Minimum bid',
  willReleaseDroppableGames: 'Drops allowed (will release)',
  willNotReleaseDroppableGames: 'Drops allowed (will not release)',
  unrestrictedReleaseStatusDroppableGames: 'Drops allowed (any status)',
  unlimitedWillNotReleaseDroppableGames: 'Unlimited drops of games that will not release',
  counterPicksBlockDrops: 'Counter picks block drops',
  dropOnlyDraftGames: 'Only drafted games can be dropped',
  grantSuperDrops: 'Super drops',
  oneShotMode: 'One-shot mode',
};
const WORDS = { DirectorsCut: "Director's cut", FreeToPlay: 'Free to play' };
/** "SecretBidding" -> "Secret bidding" */
const words = (s) => {
  if (WORDS[s]) return WORDS[s];
  const t = String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const fmtVal = (k, v) => {
  if (v == null) return '--';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (k === 'counterPickDeadline') return fmt.dayMonth(v);
  if (k === 'minimumBidAmount') return fmt.money(v);
  if (typeof v === 'number') return String(v);
  return words(v);
};
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);

function buildRows() {
  const rows = [];
  const keys = [...new Set(YEARS.flatMap((y) => Object.keys(Y(y).settings || {})))];
  const plain = (label, get, opts = {}) => rows.push({ label, cells: YEARS.map((y) => { const v = get(y); return { text: v.text, key: v.key ?? v.text, html: v.html }; }), ...opts });

  plain('Players', (y) => ({ text: String(Y(y).pubs.length) }), { phrase: 'the league', unit: 'players' });
  for (const k of keys) {
    plain(LABELS[k] || words(k), (y) => { const v = (Y(y).settings || {})[k]; return { text: fmtVal(k, v) }; }, { phrase: lc(LABELS[k] || words(k)) });
  }
  plain('Draft date', (y) => ({ text: fmt.date(Y(y).draft && Y(y).draft.date) }), { nodiff: true });
  plain('Games drafted', (y) => ({ text: Y(y).draft && Y(y).draft.games != null ? String(Y(y).draft.games) : '--' }), { phrase: 'games drafted' });
  plain('Counter picks drafted', (y) => ({ text: Y(y).draft && Y(y).draft.cps != null ? String(Y(y).draft.cps) : '--' }), { phrase: 'counter picks drafted' });
  rows.push({
    label: 'Banned tags', tags: true,
    cells: YEARS.map((y) => {
      const t = [...(Y(y).banned || [])].sort();
      return { list: t, key: t.join('|'), html: t.length ? t.map((x) => `<span class="badge tag">${esc(words(x))}</span>`).join('') : '<span class="muted">None</span>' };
    }),
  });
  if (YEARS.some((y) => (Y(y).required || []).length)) {
    rows.push({
      label: 'Required tags', tags: true,
      cells: YEARS.map((y) => { const t = [...(Y(y).required || [])].sort(); return { list: t, key: t.join('|'), html: t.length ? t.map((x) => `<span class="badge tag">${esc(words(x))}</span>`).join('') : '<span class="muted">None</span>' }; }),
    });
  }
  plain('Eligibility overrides', (y) => {
    const o = Y(y).overrides || [];
    return { text: o.length ? o.map((e) => `${e.g}: ${e.eligible ? 'eligible' : e.eligible === false ? 'not eligible' : 'reset'}`).join('; ') : 'None' };
  }, { nodiff: true });
  const C = [['trades', 'Trades made'], ['messages', 'Manager messages'], ['specialAuctions', 'Special auctions'], ['tagOverrides', 'Tag overrides']];
  for (const [k, label] of C) {
    if (!YEARS.some((y) => Y(y).counts && Y(y).counts[k] != null)) continue;
    plain(label, (y) => ({ text: Y(y).counts && Y(y).counts[k] != null ? String(Y(y).counts[k]) : '--' }), { nodiff: true });
  }

  // Mark the cells whose value differs from the season before.
  for (const r of rows) {
    r.cells.forEach((c, i) => { c.changed = !r.nodiff && i > 0 && c.key !== r.cells[i - 1].key && c.key !== '--' && r.cells[i - 1].key !== '--'; });
  }
  return rows;
}

/** One finding per season that changed, most recent first: "2022: 4 → 6 players, standard games 10 → 11". */
function changeFindings(rows) {
  const per = new Map();
  const low = (t) => (/^[A-Z][a-z]/.test(t) ? lc(t) : t);
  for (const r of rows) {
    r.cells.forEach((c, i) => {
      if (!c.changed) return;
      const y = YEARS[i], prev = r.cells[i - 1];
      const parts = [];
      if (r.tags) {
        const add = c.list.filter((t) => !prev.list.includes(t)).map(words);
        const rem = prev.list.filter((t) => !c.list.includes(t)).map(words);
        if (add.length) parts.push(`${lc(r.label)} added <b>${esc(add.join(', '))}</b>`);
        if (rem.length) parts.push(`${lc(r.label)} dropped <b>${esc(rem.join(', '))}</b>`);
      } else if (r.unit) parts.push(`${esc(prev.text)} → <b>${esc(c.text)}</b> ${esc(r.unit)}`);
      else parts.push(`${esc(r.phrase)} ${esc(low(prev.text))} → <b>${esc(low(c.text))}</b>`);
      if (!per.has(y)) per.set(y, []);
      per.get(y).push(...parts);
    });
  }
  if (!per.size) return [`The rules have not changed since <span class="fig">${esc(YEARS[0])}</span>.`];
  return [...per.entries()].sort((a, b) => b[0] - a[0]).map(([y, a]) => `<span class="fig">${esc(y)}</span>: ${a.join(', ')}.`);
}

export default function mount(root) {
  root.classList.add('rules');
  const rows = buildRows();
  const thead = h('thead', {}, h('tr', {}, [h('th', { scope: 'col', class: 'rules-first' }, 'Setting'), ...YEARS.map((y) => h('th', { scope: 'col', class: 'c' }, String(y)))]));
  const tbody = h('tbody');
  for (const r of rows) {
    const tr = h('tr', {}, h('th', { scope: 'row', class: 'rules-first' }, r.label));
    r.cells.forEach((c, i) => {
      const td = h('td', { class: 'rules-cell' + (r.tags ? ' rules-tags' : '') + (c.changed ? ' is-changed' : ''), 'data-i': i });
      if (c.html) td.innerHTML = `<div class="rules-badges">${c.html}</div>`; else td.textContent = c.text;
      if (c.changed) {
        td.append(h('span', { class: 'rules-ring', 'aria-hidden': 'true' }));
        td.append(h('span', { class: 'sr-only' }, ` (changed from ${YEARS[i - 1]})`));
      }
      tr.append(td);
    });
    tbody.append(tr);
  }
  const table = h('table', { class: 'fc-table rules-table' }, [thead, tbody]);
  root.append(findings(changeFindings(rows)));
  root.append(h('div', { class: 'panel rules-panel' }, [
    h('div', { class: 'panel-head' }, 'Rules by season'),
    h('div', { class: 'table-scroll rules-scroll' }, table),
    h('div', { class: 'panel-body' }, h('ul', { class: 'legend' }, h('li', {}, [h('i', { class: 'rules-key', 'aria-hidden': 'true' }), 'Gold outline: different from the season before']))),
  ]));

  // ----- motion: the changes light up season by season, left to right -----
  const rings = [...table.querySelectorAll('.rules-ring')];
  if (!rings.length || reducedMotion()) return;
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    gsap.fromTo(rings, { autoAlpha: 0, scale: 1.35 }, {
      autoAlpha: 1, scale: 1, duration: 0.45, ease: 'expo.out', clearProps: 'transform',
      stagger: (i, el) => (+el.parentElement.dataset.i - 1) * 0.32 + 0.15,
    });
  }, { rootMargin: '0px 0px -20% 0px' });
  io.observe(table);
}
