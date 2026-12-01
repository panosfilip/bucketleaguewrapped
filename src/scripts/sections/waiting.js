import '../../styles/sections/waiting.css';
import { D, fmt, esc, h, pname, coverHtml, findings } from '../core.js';
import { stillWaiting, tops } from '../../lib/analytics.mjs';
import { predict2027 } from '../../lib/predict2027.mjs';
import slate from '../../../data/slate2027.json';

// Games picked in the active season that have not released. Facts from the export only.
const yearOf = (g) => {
  const m = /^(\d{4})/.exec(String(g.rd || g.est || '').trim());
  return m && !/later/i.test(String(g.est || '')) ? +m[1] : null;
};
const when = (g) => (g.rd ? fmt.date(g.rd) : String(g.est || 'No date').trim());
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// The predicted draft for next season: each player's first three games and the rule behind each.
function prediction() {
  const base = document.querySelector('main')?.dataset.base || '/';
  const P = predict2027(D, slate);
  const rows = [...P.rosters].sort((a, b) => P.order.indexOf(a.player) - P.order.indexOf(b.player)).map((r) => h('tr', {}, [
    h('td', {}, [
      h('span', { html: pname(r.player) }),
      h('span', { class: 'waiting-pub' }, r.publisher),
    ]),
    h('td', {}, r.games.slice(0, 3).map((g) => g.name).join(', ')),
  ]));
  return h('div', { class: 'waiting-pred' }, [
    h('h3', { class: 'waiting-h' }, `Predicted ${P.year} picks`),
    h('p', { class: 'waiting-lead' }, `Our guess at the ${P.year} draft. You go back to the games and series you always pick, then take your usual genre and game maker. ${P.base} is not over, so the draft order can still change.`),
    h('p', { class: 'waiting-cta' }, h('a', { class: 'btn', href: `${base}2027/` }, `See the ${P.year} league page`)),
    h('div', { class: 'table-scroll' }, h('table', { class: 'fc-table waiting-predtable' }, [
      h('thead', {}, h('tr', {}, [h('th', { scope: 'col' }, 'Player'), h('th', { scope: 'col' }, 'First three picks')])),
      h('tbody', {}, rows),
    ])),
    P.listVerified ? null : h('p', { class: 'note' }, `The ${slate.games.length} new ${P.year} games are our own guess at the line-up, not Fantasy Critic's list. The publisher names are jokes.`),
  ]);
}

export default function mount(root) {
  root.classList.add('waiting');
  root.append(prediction(), h('h3', { class: 'waiting-h' }, 'Still waiting'));
  const { year, games } = stillWaiting(D);
  if (!games.length) {
    root.append(h('p', { class: 'note' }, `Every game picked in ${year} has released.`));
    return;
  }

  const F = (n) => `<span class="fig">${n}</span>`;
  const B = (s) => `<b>${esc(s)}</b>`;
  const held = games.filter((g) => g.now.some((x) => x.active));
  const heldLater = held.filter((g) => (yearOf(g) || 0) > year);
  const dueThisYear = games.filter((g) => yearOf(g) === year && g.rd);
  const items = [];
  if (heldLater.length) {
    items.push(`${F(heldLater.length)} ${heldLater.length === 1 ? 'game' : 'games'} still on a ${year} roster ${heldLater.length === 1 ? 'has' : 'have'} a ${year + 1} release date: ${list(heldLater.map((g) => esc(g.n)))}.`);
  }
  const counts = new Map();
  for (const g of held) for (const x of g.now.filter((n) => n.active)) counts.set(x.player, (counts.get(x.player) || 0) + 1);
  const most = tops([...counts.entries()], ([, n]) => n);
  if (most.length && most[0][1] > 1) {
    items.push(`${list(most.map(([p]) => B(p)))} ${most.length === 1 ? 'holds' : 'each hold'} ${F(most[0][1])} unreleased games, the most in the league.`);
  }
  if (dueThisYear.length) {
    items.push(`${F(dueThisYear.length)} ${dueThisYear.length === 1 ? 'game has' : 'games have'} a release date before the end of ${year}: ${list(dueThisYear.map((g) => `${esc(g.n)} (${fmt.dayMonth(g.rd)})`))}.`);
  }

  const who = (x, y) => h('span', { class: 'waiting-who' }, [
    y ? h('span', { class: 'waiting-y' }, String(y)) : null,
    h('span', { html: pname(x.player) }),
    x.active ? null : h('span', { class: 'badge tag' }, 'dropped'),
  ]);

  const rows = games.map((g) => h('tr', {}, [
    h('td', {}, h('div', { class: 'waiting-game' }, [
      h('span', { class: 'waiting-cov', html: coverHtml(g.g, 76) }),
      h('span', {}, [
        h('b', { class: 'waiting-name' }, g.n),
        h('span', { class: 'waiting-sub' }, when(g)),
      ]),
    ])),
    h('td', { class: 'waiting-date' }, when(g)),
    h('td', {}, h('div', { class: 'waiting-list' }, [...g.now.map((x) => who(x, year)), ...g.before.map((x) => who(x, x.y))])),
  ]));

  root.append(
    findings(items),
    h('div', { class: 'table-scroll' }, h('table', { class: 'fc-table waiting-table' }, [
      h('caption', { class: 'sr-only' }, `Games picked in ${year} that have not released`),
      h('thead', {}, h('tr', {}, [
        h('th', { scope: 'col' }, 'Game'),
        h('th', { scope: 'col', class: 'waiting-date' }, 'Release date'),
        h('th', { scope: 'col' }, 'Picked by'),
      ])),
      h('tbody', {}, rows),
    ])),
    h('p', { class: 'note' }, `Release dates are the ones in the ${year} Fantasy Critic export. Games picked only in earlier seasons are not listed: those exports stop at the end of their season, so they do not show whether a game has released since.`),
  );
}
