// Runs in the Wrapped and player pages. When the main page shows them in its overlay
// (?pane=1, inside a frame): hide the link back to the league, keep ?pane=1 when switching
// player, send other links to the full window, and close the overlay on Esc or "back to the league".
(function () {
  if (!new URLSearchParams(location.search).has('pane') || window.parent === window) return;
  document.documentElement.classList.add('in-pane');
  const closeOverlay = () => window.parent.postMessage('overlay-close', location.origin);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeOverlay(); } });
  addEventListener('DOMContentLoaded', () => {
    const base = document.documentElement.dataset.base || '/';
    for (const a of document.querySelectorAll('a[href]')) {
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin) { a.target = '_top'; continue; }
      const rest = u.pathname.startsWith(base) ? u.pathname.slice(base.length) : null;
      if (rest === '' && u.hash) { a.addEventListener('click', (e) => { e.preventDefault(); closeOverlay(); }); continue; }
      if (rest && /^(wrapped|players)\/[^/]+\/$/.test(rest)) { u.searchParams.set('pane', '1'); a.href = u.href; continue; }
      a.target = '_top';
    }
  });
})();
