import { YEARS, season, onVisible } from './core.js';
import './overlay.js';

// Each section lives in its own module and mounts into <div data-mount="name">.
const sections = {
  race: () => import('./sections/race.js'),
  champions: () => import('./sections/champions.js'),
  wrapped: () => import('./sections/wrapped.js'),
  quiz: () => import('./sections/quiz.js'),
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
  waiting: () => import('./sections/waiting.js'),
  records: () => import('./sections/records.js'),
  log: () => import('./sections/log.js'),
  rules: () => import('./sections/rules.js'),
  alltime: () => import('./sections/alltime.js'),
};

// Each mount point runs at most once; `mounts` keeps its promise so a jump can wait for it.
const mounts = new Map();
const mountOne = (root) => {
  if (!mounts.has(root)) {
    const load = sections[root.dataset.mount];
    mounts.set(root, load().then((m) => m.default(root)).catch((err) => {
      console.error(`[${root.dataset.mount}]`, err);
      root.textContent = 'This section failed to load.';
    }));
  }
  return mounts.get(root);
};
const roots = [...document.querySelectorAll('[data-mount]')].filter((r) => sections[r.dataset.mount]);
for (const root of roots) {
  // The first screen mounts at once; the rest mount shortly before they scroll into view.
  root.dataset.mount === 'race' ? mountOne(root) : onVisible(root, () => mountOne(root), '600px');
}

// Jumping to a section (a #link or the nav): sections above it grow when they mount, which would
// push the target out of view. So mount everything up to and including the target, then scroll.
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function jumpTo(id, smooth) {
  const target = id && document.getElementById(id);
  if (!target) return;
  const before = roots.filter((r) => r === target || target.contains(r)
    || (r.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING));
  await Promise.all(before.map(mountOne));
  await frame();
  target.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' });
}
// Old section ids that were renamed, so links already shared still land in the right place.
const RENAMED = { players: 'wrapped' };
const hashId = () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!RENAMED[id]) return id;
  history.replaceState(null, '', `#${RENAMED[id]}`);
  return RENAMED[id];
};
if (location.hash) {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  jumpTo(hashId(), false);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const id = a.getAttribute('href').slice(1);
  if (!id || !document.getElementById(id)) return;
  e.preventDefault();
  history.pushState(null, '', `#${id}`);
  jumpTo(id, true);
});
window.addEventListener('popstate', () => jumpTo(hashId(), false));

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
