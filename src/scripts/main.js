import { YEARS, season, onVisible } from './core.js';

// Each section lives in its own module and mounts into <div data-mount="name">.
const sections = {
  race: () => import('./sections/race.js'),
  champions: () => import('./sections/champions.js'),
  universes: () => import('./sections/universes.js'),
  dynasty: () => import('./sections/dynasty.js'),
  galaxy: () => import('./sections/galaxy.js'),
  draft: () => import('./sections/draft.js'),
  hof: () => import('./sections/hof.js'),
  shelves: () => import('./sections/shelves.js'),
  sabotage: () => import('./sections/sabotage.js'),
  auction: () => import('./sections/auction.js'),
  sagas: () => import('./sections/sagas.js'),
  facts: () => import('./sections/facts.js'),
  log: () => import('./sections/log.js'),
  rules: () => import('./sections/rules.js'),
  alltime: () => import('./sections/alltime.js'),
};

for (const root of document.querySelectorAll('[data-mount]')) {
  const load = sections[root.dataset.mount];
  if (!load) continue;
  const run = () => load().then((m) => m.default(root)).catch((err) => {
    console.error(`[${root.dataset.mount}]`, err);
    root.textContent = 'This section failed to load.';
  });
  // The first screen mounts at once; the rest mount shortly before they scroll into view.
  root.dataset.mount === 'race' ? run() : onVisible(root, run, '600px');
}

// Season picker in the top bar drives every per-season section.
const pick = document.getElementById('season');
pick.value = String(season.get());
pick.addEventListener('change', () => season.set(pick.value));
season.on((y) => { pick.value = String(y); document.querySelectorAll('[data-season-label]').forEach((n) => (n.textContent = y)); });

// Highlight the section in view in the nav, and keep that link scrolled into sight on phones.
const links = new Map([...document.querySelectorAll('.secnav a')].map((a) => [a.getAttribute('href').slice(1), a]));
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    links.forEach((a) => a.removeAttribute('aria-current'));
    const a = links.get(e.target.id);
    if (a) { a.setAttribute('aria-current', 'true'); a.parentElement.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' }); }
  }
}, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main > section[id]').forEach((s) => io.observe(s));

// "?shot" makes the top bar scroll with the page, so full-page screenshots are not covered by it.
if (new URLSearchParams(location.search).has('shot')) document.querySelector('.topbar').style.position = 'static';
