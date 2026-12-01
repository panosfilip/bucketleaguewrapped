import '../../styles/sections/players.css';
import { D, YEARS, fmt, esc, h, pname, icon, coverHtml, findings } from '../core.js';
import { computeAllProfiles, computeRecords, tops, fmtClock } from '../../lib/analytics.mjs';

// Links to the seven players' Wrapped stories, and the league records that the other sections do not cover.
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

export default function mount(root) {
  root.classList.add('players');
  const base = document.querySelector('main')?.dataset.base || '/';
  const { profiles, idx, openYears } = computeAllProfiles(D);
  const records = computeRecords(D);
  const fin = idx.finYears;
  const B = (s) => `<b>${esc(s)}</b>`;
  const F = (s) => `<span class="fig">${esc(s)}</span>`;
  const open = openYears.length ? ` (${openYears.join(', ')} is still in progress)` : '';

  const items = [];
  const clocked = profiles.filter((p) => p.avgClockSec != null);
  const fast = tops(clocked, (p) => p.avgClockSec, 1);
  const slow = tops(clocked, (p) => p.avgClockSec);
  if (fast.length && slow.length && fast[0] !== slow[0]) {
    items.push(`${list(fast.map((p) => B(p.player)))} ${fast.length === 1 ? 'takes' : 'take'} ${F(fmtClock(fast[0].avgClockSec))} per draft pick on average. ${list(slow.map((p) => B(p.player)))} ${slow.length === 1 ? 'takes' : 'take'} ${F(fmtClock(slow[0].avgClockSec))}${open}.`);
  }
  const rare = tops(profiles, (p) => p.dna.avgGlobalPct, 1);
  const common = tops(profiles, (p) => p.dna.avgGlobalPct);
  if (rare.length && common.length && rare[0] !== common[0]) {
    items.push(`On average ${F(rare[0].dna.avgGlobalPct.toFixed(1) + '%')} of Fantasy Critic leagues picked the games ${list(rare.map((p) => B(p.player)))} kept, the lowest share. For ${list(common.map((p) => B(p.player)))} it is ${F(common[0].dna.avgGlobalPct.toFixed(1) + '%')}, the highest${open}.`);
  }

  const cards = profiles.map((p) => h('li', {}, h('a', { class: 'players-card', href: `${base}wrapped/${p.slug}/` }, [
    h('span', { class: 'players-card-name', html: pname(p.player) }),
    h('span', { class: 'players-card-stats' }, [
      `${p.seasons.length} ${p.seasons.length === 1 ? 'season' : 'seasons'}`,
      h('span', { class: 'players-titles', html: `${icon.crown}<span>${p.titles.length} ${p.titles.length === 1 ? 'title' : 'titles'}</span>` }),
      `${fmt.pts(p.totalPtsFin, 1)} pts`,
    ]),
    h('span', { class: 'players-card-go' }, 'Open Wrapped'),
  ])));

  const recordRows = records.map((r) => h('tr', {}, [
    h('td', {}, h('div', { class: 'players-rec' }, [
      r.gameKey ? h('span', { class: 'players-cov', html: coverHtml(r.gameKey, 76) }) : null,
      h('span', {}, [
        h('b', { class: 'players-rec-title' }, r.title),
        h('span', { class: 'players-rec-detail' }, r.detail),
      ]),
    ])),
    h('td', {}, h('div', { class: 'players-who' }, r.players.map((pl) => h('span', { html: pname(pl) })))),
    h('td', { class: 'n players-fig' }, r.metric),
  ]));

  root.append(
    h('div', { class: 'players-grid' }, [
      h('ul', { class: 'players-cards' }, cards),
      h('p', { class: 'note' }, `Titles and points cover finished seasons (${fin[0]} to ${fin[fin.length - 1]}).`),
    ]),
    items.length ? findings(items) : null,
    h('div', { class: 'players-grid' }, [
      h('div', {}, [
        h('h3', { class: 'players-h' }, 'Records'),
        h('div', { class: 'table-scroll' }, h('table', { class: 'fc-table players-records' }, [
          h('thead', {}, h('tr', {}, [
            h('th', { scope: 'col' }, 'Record'),
            h('th', { scope: 'col' }, 'Player'),
            h('th', { scope: 'col', class: 'n' }, 'Figure'),
          ])),
          h('tbody', {}, recordRows),
        ])),
        h('p', { class: 'note' }, `Records cover ${YEARS[0]} to ${YEARS[YEARS.length - 1]}${openYears.length ? `, and ${openYears.join(', ')} is still in progress, so they can change` : ''}. Draft time is the gap between the previous pick and the player's own pick. Gaps longer than an hour are left out.`),
      ]),
    ]),
  );
}
