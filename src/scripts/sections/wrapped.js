import '../../styles/sections/wrapped.css';
import { D, fmt, h, pname, icon } from '../core.js';
import { computeAllProfiles } from '../../lib/analytics.mjs';

// One card per player: their Wrapped story, and their page with all the numbers.
export default function mount(root) {
  root.classList.add('wrapped');
  const base = document.querySelector('main')?.dataset.base || '/';
  const { profiles, idx } = computeAllProfiles(D);
  const fin = idx.finYears;

  const cards = profiles.map((p) => h('li', { class: 'wrapped-card' }, [
    h('span', { class: 'wrapped-card-name', html: pname(p.player) }),
    h('span', { class: 'wrapped-card-stats' }, [
      `${p.seasons.length} ${p.seasons.length === 1 ? 'season' : 'seasons'}`,
      h('span', { class: 'wrapped-titles', html: `${icon.crown}<span>${p.titles.length} ${p.titles.length === 1 ? 'title' : 'titles'}</span>` }),
      `${fmt.pts(p.totalPtsFin, 1)} pts`,
    ]),
    h('span', { class: 'wrapped-card-links' }, [
      h('a', { class: 'wrapped-go', href: `${base}wrapped/${p.slug}/`, 'data-name': p.player }, 'Open Wrapped'),
      h('a', { class: 'wrapped-more', href: `${base}players/${p.slug}/`, 'data-name': p.player }, 'All numbers'),
    ]),
  ]));

  root.append(
    h('ul', { class: 'wrapped-cards' }, cards),
    h('p', { class: 'note' }, `Titles and points cover finished seasons (${fin[0]} to ${fin[fin.length - 1]}).`),
  );
}

