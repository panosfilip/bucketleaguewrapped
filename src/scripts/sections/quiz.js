import '../../styles/sections/quiz.css';
import gsap from 'gsap';
import { D, Y, PLAYERS, allPicks, pname, fmt, h, esc, coverHtml, icon, reducedMotion } from '../core.js';

// Quiz: a game and a season, guess which player had it on their roster.
const ROUND = 10;
const BEST_KEY = 'lbl-quiz-best';
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 12.6 1.9 8.3l1.6-1.6 2.7 2.7 6.3-6.3 1.6 1.6z"/></svg>';
const CROSS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.6 2 4.4 4.4L12.4 2 14 3.6 9.6 8l4.4 4.4-1.6 1.6L8 9.6 3.6 14 2 12.4 6.4 8 2 3.6z"/></svg>';

/** Every question the data can answer without doubt: a standard pick (drafted or won by bid, kept or
 *  dropped) that exactly one player held in that season. Counter picks are left out. One row per
 *  season and game; if the same player held it twice that season, the row still on the roster wins. */
export function quizPool() {
  const by = new Map();
  for (const r of allPicks()) {
    if (r.cp) continue;
    const k = `${r.y}|${r.g}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(r);
  }
  const out = [];
  for (const rows of by.values()) {
    if (new Set(rows.map((r) => r.player)).size !== 1) continue;
    out.push(rows.find((r) => r.active) || rows[0]);
  }
  return out;
}

const shuffled = (a) => {
  const s = [...a];
  for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  return s;
};
const gname = (r) => ((r.game && r.game.n) || r.n || '').trim();
const playersOf = (y) => PLAYERS.filter((p) => Y(y).pubs.some((pub) => pub.player === p));
const readBest = () => { try { const raw = localStorage.getItem(BEST_KEY); const v = raw == null || raw === '' ? NaN : +raw; return Number.isInteger(v) && v >= 0 && v <= ROUND ? v : null; } catch { return null; } };
const writeBest = (v) => { try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* private mode: the best score is not kept */ } };

export default function mount(root) {
  root.classList.add('quiz');
  const all = quizPool();
  let qs = [], at = 0, answers = [];

  const headText = h('h3', { class: 'quiz-title' });
  const headScore = h('span', { class: 'quiz-score' });
  const body = h('div', { class: 'quiz-body' });
  const panel = h('div', { class: 'panel quiz-panel' }, [h('div', { class: 'panel-head quiz-head' }, [headText, headScore]), body]);
  // On a phone the panel is about as tall as the screen. When a new question or the result replaces
  // the content, bring the top of the panel back under the top bar if it has scrolled above it.
  const toTop = () => {
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (panel.getBoundingClientRect().top < pad - 1) panel.scrollIntoView({ block: 'start' });
  };
  root.append(
    panel,
    h('p', { class: 'note' }, 'Questions use games that one player held in that season, drafted or won by bid, kept or dropped. Counter picks are left out.'),
  );

  const right = () => answers.filter((a, i) => a === qs[i].player).length;

  function newRound() {
    // No game appears twice in a round, even when it was picked in several seasons.
    const seen = new Set();
    qs = [];
    for (const r of shuffled(all)) {
      const id = (r.game && r.game.id) || r.g;
      if (seen.has(id)) continue;
      seen.add(id);
      qs.push(r);
      if (qs.length === ROUND) break;
    }
    at = 0;
    answers = [];
  }

  /** The row of squares: one per question, filled when answered. Decorative; the head carries the text. */
  const progress = () => h('ol', { class: 'quiz-prog', 'aria-hidden': 'true' }, qs.map((q, i) => h('li', {
    class: i < answers.length ? (answers[i] === q.player ? 'is-right' : 'is-wrong') : i === at ? 'is-now' : null,
  })));

  function head() {
    const n = answers.length;
    headScore.textContent = n ? `${right()} of ${n} right` : '';
  }

  function question(moveFocus) {
    const q = qs[at];
    const opts = playersOf(q.y);
    headText.textContent = `Question ${at + 1} of ${qs.length}`;
    head();

    const prog = progress();
    const verdict = h('p', { class: 'quiz-verdict', role: 'status' });
    const facts = h('dl', { class: 'quiz-facts' });
    const next = h('button', { type: 'button', class: 'btn quiz-next', hidden: true }, at === qs.length - 1 ? 'See the result' : 'Next game');
    const ask = h('p', { class: 'quiz-ask', tabindex: '-1', html: `Who had <b>${esc(gname(q))}</b> on their roster in <b>${q.y}</b>?` });
    const buttons = opts.map((p) => h('button', { type: 'button', class: 'quiz-opt', 'data-player': p, html: pname(p) }));
    const list = h('div', { class: 'quiz-opts', role: 'group', 'aria-label': 'Players' }, buttons);

    function answer(p, btn) {
      if (answers.length > at) return;
      answers.push(p);
      const ok = p === q.player;
      for (const b of buttons) {
        // aria-disabled keeps keyboard focus where it is; a real disabled attribute would drop it.
        b.setAttribute('aria-disabled', 'true');
        if (b.dataset.player === q.player) { b.classList.add('is-right'); b.insertAdjacentHTML('beforeend', `<span class="quiz-mark">${CHECK}<span class="quiz-sr">, the right answer</span></span>`); }
        else if (b === btn) { b.classList.add('is-wrong'); b.insertAdjacentHTML('beforeend', `<span class="quiz-mark">${CROSS}<span class="quiz-sr">, your answer</span></span>`); }
      }
      list.classList.add('is-done');
      verdict.innerHTML = `${ok ? 'Right.' : 'Wrong.'} <b>${esc(q.player)}</b> had it.`;
      verdict.classList.add(ok ? 'is-right' : 'is-wrong');

      const open = !Y(q.y).finished;
      const rows = [
        ['Publisher', esc(q.pub)],
        ['How', q.pick != null ? `Draft, pick ${q.pick}` : q.bid != null ? `Bid, ${fmt.money(q.bid)}` : 'Added after the draft'],
        ['Critic score', fmt.score(q.cs)],
        // A game with no critic score has not scored; show a dash, not a zero.
        [open ? 'Points so far' : 'Points', q.cs == null && !q.pts ? '--' : fmt.signed(q.pts)],
        !q.active && q.rm ? ['Removed', fmt.date(q.rm)] : null,
      ].filter(Boolean);
      facts.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

      const fresh = progress();
      prog.replaceWith(fresh);
      head();
      next.hidden = false;
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
      if (!reducedMotion()) {
        gsap.from(fresh.children[at], { scale: 0.2, duration: 0.35, ease: 'back.out(2.2)', clearProps: 'transform' });
        gsap.from([verdict, facts], { y: 8, autoAlpha: 0, duration: 0.25, ease: 'power2.out', stagger: 0.05, clearProps: 'transform,opacity,visibility' });
      }
    }
    buttons.forEach((b) => b.addEventListener('click', () => answer(b.dataset.player, b)));
    next.addEventListener('click', () => { at += 1; at < qs.length ? question(true) : result(); });

    body.replaceChildren(
      prog,
      h('div', { class: 'quiz-q' }, [
        h('div', { class: 'quiz-cov', html: coverHtml(q.g, 240) }),
        h('div', { class: 'quiz-main' }, [ask, list, h('div', { class: 'quiz-reveal' }, [verdict, facts]), next]),
      ]),
    );
    if (moveFocus) { ask.focus({ preventScroll: true }); toTop(); }
  }

  function result() {
    const score = right();
    const before = readBest();
    if (before == null || score > before) writeBest(score);
    headText.textContent = 'Result';
    headScore.textContent = '';

    const again = h('button', { type: 'button', class: 'btn quiz-again', html: `${icon.restart}<span>Play again</span>` });
    const canShare = typeof navigator.share === 'function';
    const share = h('button', { type: 'button', class: 'btn ghost quiz-share' }, canShare ? 'Share result' : 'Copy result');
    // The bubble is the visible feedback and the live region. It sits outside the button so it is announced.
    const tip = h('span', { class: 'quiz-tip', role: 'status' });
    const final = h('p', { class: 'quiz-final', tabindex: '-1', html: `<span class="total-box">${score}</span><span>of ${qs.length} right</span>` });
    const best = before == null ? null
      : h('p', { class: 'quiz-best' }, score > before ? `Your best on this device. Before this round it was ${before} of ${ROUND}.` : `Your best on this device: ${before} of ${ROUND}.`);

    const tr = qs.map((q, i) => {
      const ok = answers[i] === q.player;
      return `<tr><td class="quiz-t-game">${esc(gname(q))} <span class="quiz-t-y">${q.y}</span></td><td>${pname(q.player)}</td>`
        + `<td class="${ok ? 'quiz-t-ok' : 'quiz-t-no'}">${ok ? `${CHECK}<span class="quiz-sr">Right</span>` : pname(answers[i])}</td></tr>`;
    }).join('');
    const table = h('div', { class: 'table-scroll', html: `<table class="fc-table quiz-table"><thead><tr><th>Game and season</th><th>Picked by</th><th>Your answer</th></tr></thead><tbody>${tr}</tbody></table>` });

    let timer, last = '';
    function report(ok) {
      clearTimeout(timer);
      let msg = ok ? 'Copied' : 'Copy failed';
      // VoiceOver skips a message identical to the previous one; a no-break space makes it differ.
      if (msg === last) msg += ' ';
      last = msg;
      tip.textContent = '';
      tip.classList.toggle('is-bad', !ok);
      requestAnimationFrame(() => { tip.textContent = msg; tip.classList.add('on'); });
      timer = setTimeout(() => { tip.classList.remove('on'); tip.textContent = ''; }, 2000);
    }
    share.addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}#quiz`;
      const text = `${D.league.name} quiz: ${score} of ${qs.length} right.`;
      if (canShare) {
        try { await navigator.share({ text, url }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(`${text} ${url}`); report(true); } catch { report(false); }
    });
    again.addEventListener('click', () => { newRound(); question(true); });

    body.replaceChildren(
      progress(),
      h('div', { class: 'quiz-end' }, [final, best, h('div', { class: 'quiz-actions' }, [again, h('span', { class: 'quiz-copy' }, [share, tip])])]),
      table,
    );
    final.focus({ preventScroll: true });
    toTop();
  }

  newRound();
  question(false);
}
