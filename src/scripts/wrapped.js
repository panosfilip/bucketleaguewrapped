// Wrapped story controls: one slide at a time, Back/Next buttons, tap left or right,
// arrow keys, a clickable progress bar, a player switcher, and the share image.
// No auto-advance. Without this script every slide shows, one under the other.

const app = document.getElementById('w-app');
if (app) {
  const base = app.dataset.base || '/';
  const slides = [...app.querySelectorAll('.w-slide')];
  const segs = [...app.querySelectorAll('.w-seg')];
  const prev = document.getElementById('w-prev');
  const next = document.getElementById('w-next');
  const count = document.getElementById('w-count');
  const stage = document.getElementById('w-stage');
  let index = -1;

  function go(i, dir = 0) {
    const n = Math.max(0, Math.min(slides.length - 1, i));
    if (n === index) return;
    index = n;
    slides.forEach((s, k) => {
      s.hidden = k !== n;
      s.classList.toggle('is-on', k === n);
    });
    slides[n].dataset.dir = dir < 0 ? 'back' : 'fwd';
    segs.forEach((b, k) => {
      b.classList.toggle('is-done', k < n);
      b.classList.toggle('is-on', k === n);
      if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    prev.disabled = n === 0;
    next.disabled = n === slides.length - 1;
    count.textContent = `${n + 1} of ${slides.length}: ${slides[n].dataset.title}`;
    stage.scrollTop = 0;
  }

  // Start slide: ?slide=3 or #3 (1-based), for links and screenshots.
  const q = new URLSearchParams(location.search).get('slide') || location.hash.replace('#', '');
  go(Math.max(0, (parseInt(q, 10) || 1) - 1));

  prev.addEventListener('click', () => go(index - 1, -1));
  next.addEventListener('click', () => go(index + 1, 1));
  segs.forEach((b, k) => b.addEventListener('click', () => go(k, k < index ? -1 : 1)));

  // Tap the left third to go back, the rest to go forward. Links, buttons and fields keep their own click.
  stage.addEventListener('click', (e) => {
    if (e.target.closest('a, button, select, input, label')) return;
    if (window.getSelection()?.toString()) return;
    const r = stage.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) go(index - 1, -1);
    else go(index + 1, 1);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.target instanceof Element && e.target.closest('select, input, textarea')) || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1, -1); }
    else if (e.key === 'Home') { e.preventDefault(); go(0, -1); }
    else if (e.key === 'End') { e.preventDefault(); go(slides.length - 1, 1); }
  });

  const sw = document.getElementById('w-switch');
  // Inside the main page's overlay (?pane=1) the switcher stays in the overlay.
  sw?.addEventListener('change', () => { location.href = `${base}wrapped/${sw.value}/${new URLSearchParams(location.search).has('pane') ? '?pane=1' : ''}`; });

  // ---------- share ----------
  const status = document.getElementById('w-status');
  const say = (t) => { status.textContent = t; };
  const card = JSON.parse(document.getElementById('w-card-data').textContent);

  document.getElementById('w-copy')?.addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied.');
    } catch {
      say(`Copy this link: ${url}`);
    }
  });

  document.getElementById('w-download')?.addEventListener('click', () => {
    const c = drawCard(card);
    const a = document.createElement('a');
    a.download = `${card.slug}-wrapped.png`;
    a.href = c.toDataURL('image/png');
    a.click();
    say('Image saved.');
  });
}

/** The share image: 1080 x 1350, drawn on a canvas in the site's look (no remote images, so the canvas stays exportable). */
function drawCard(s) {
  const W = 1080, H = 1350, M = 60, X = M + 44, IW = W - 2 * X;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';

  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1c1c1c'; g.fillRect(M, M, W - 2 * M, H - 2 * M);
  g.strokeStyle = '#dee2e6'; g.lineWidth = 2; g.strokeRect(M + 1, M + 1, W - 2 * M - 2, H - 2 * M - 2);

  // Gold header strip with the league name.
  g.fillStyle = '#d6993a'; g.fillRect(M, M, W - 2 * M, 96);
  g.fillStyle = '#000'; g.font = `700 40px ${font}`; g.textBaseline = 'middle';
  g.fillText(s.league, X, M + 49);
  g.textAlign = 'right'; g.fillText('Wrapped', W - X, M + 49); g.textAlign = 'left';

  // Name with the player's colour square, then the nickname.
  let y = M + 96 + 120;
  g.fillStyle = s.hex; g.fillRect(X, y - 30, 60, 60);
  g.fillStyle = '#fff'; g.font = `700 96px ${font}`;
  g.fillText(s.player, X + 88, y + 4, IW - 88);
  y += 84;
  if (s.nick) {
    g.fillStyle = '#d6993a'; g.font = `700 46px ${font}`;
    g.fillText(s.nick, X, y);
    y += 40;
  }

  // Fact rows, table style: alternating rows, hairline grid.
  y += 40;
  const rowH = 168;
  s.rows.forEach(([k, v], i) => {
    g.fillStyle = i % 2 === 0 ? '#333' : '#1c1c1c'; g.fillRect(X, y, IW, rowH);
    g.strokeStyle = '#dee2e6'; g.lineWidth = 2; g.strokeRect(X, y, IW, rowH);
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#bdbdbd'; g.font = `600 32px ${font}`;
    g.fillText(k, X + 28, y + 50);
    g.fillStyle = '#fff'; g.font = `700 42px ${font}`;
    wrap(g, v, X + 28, y + 104, IW - 56, 50, 2);
    y += rowH;
  });

  // Footer.
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#bdbdbd'; g.font = `500 30px ${font}`;
  g.fillText(s.foot, X, H - M - 92, IW);
  g.fillStyle = '#d6993a'; g.font = `600 30px ${font}`;
  g.fillText(s.url, X, H - M - 44, IW);
  return c;
}

function wrap(g, text, x, y, maxW, lineH, maxLines) {
  const words = String(text).split(/\s+/);
  let line = '';
  let n = 1;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      if (n === maxLines) {
        let cut = line;
        while (cut && g.measureText(`${cut}…`).width > maxW) cut = cut.slice(0, -1);
        g.fillText(`${cut}…`, x, y);
        return;
      }
      g.fillText(line, x, y);
      line = w; y += lineH; n++;
    } else line = test;
  }
  if (line) g.fillText(line, x, y);
}
