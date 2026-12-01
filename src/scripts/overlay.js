import { h } from './core.js';

// Opens a player's Wrapped story or numbers page on top of the main page, in a frame.
// Wrapped: a centred box over a dark overlay. Numbers: a pane on the right.
// Closes with the Close button, Esc, a click outside, or "Back to the league" inside the frame
// (the framed page runs public/in-pane.js, which sends 'overlay-close').
// Without JavaScript, or with a modified click (new tab), the links stay normal page links.

const base = document.querySelector('main')?.dataset.base || '/';
let ui;

function build() {
  const title = h('h2', { class: 'overlay-title', id: 'overlay-title' }, '');
  const page = h('a', { class: 'overlay-page', target: '_blank', rel: 'noopener' }, 'Open as a page');
  const close = h('button', { class: 'btn overlay-close', type: 'button' }, 'Close');
  const frame = h('iframe', { class: 'overlay-frame', title: '' });
  const dialog = h('dialog', { class: 'overlay', closedby: 'any', 'aria-labelledby': 'overlay-title' }, [
    h('div', { class: 'overlay-bar' }, [title, page, close]),
    frame,
  ]);
  document.body.append(dialog);

  close.addEventListener('click', () => dialog.close());
  // closedby="any" closes on a backdrop click; Safari does not support it yet.
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (e) => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  }
  // Stop the framed page (and its share-image code) when the overlay closes.
  dialog.addEventListener('close', () => { frame.src = 'about:blank'; });
  addEventListener('message', (e) => {
    if (e.source === frame.contentWindow && e.data === 'overlay-close') dialog.close();
  });
  // The player switcher inside the frame changes the player: keep the title and link in step.
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc || frame.src === 'about:blank') return;
    const kind = dialog.dataset.kind;
    const name = kind === 'story' ? doc.getElementById('w-switch')?.selectedOptions[0]?.textContent : doc.querySelector('h1')?.textContent;
    if (name) setTitle(name.trim(), kind);
    const u = new URL(frame.contentWindow.location.href);
    u.searchParams.delete('pane');
    page.href = u.href;
  });

  const setTitle = (name, kind) => {
    title.textContent = kind === 'story' ? `${name}'s Wrapped` : `${name}: all numbers`;
    frame.title = title.textContent;
  };
  return { dialog, frame, page, setTitle };
}

function open(url, kind, name) {
  ui ||= build();
  ui.dialog.dataset.kind = kind;
  ui.setTitle(name, kind);
  ui.page.href = url.href;
  const inPane = new URL(url);
  inPane.searchParams.set('pane', '1');
  ui.frame.src = inPane.href;
  ui.dialog.showModal();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  const m = url.pathname.match(new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(wrapped|players)/([^/]+)/$`));
  if (!m) return;
  e.preventDefault();
  open(url, m[1] === 'wrapped' ? 'story' : 'numbers', a.dataset.name || m[2]);
});
