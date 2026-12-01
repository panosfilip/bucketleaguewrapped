import '../../styles/sections/hof.css';
import gsap from 'gsap';
import { D, PLAYERS, game, color, esc, h, reducedMotion, pname, coverHtml, gameTip, bindTip, hideTip, findings } from '../core.js';

// Hall of Fame wall: one list at a time, dealt out as cover art.
const GOOD = ['Highest Scoring', 'Best Counter Picks', 'Sleeper Factor', 'Highest Value Draft Picks', 'Highest Bid Value'];
const BAD = ['Lowest Scoring', 'Worst Counter Picks', 'Flop Factor', 'Lowest Value Draft Picks', 'Worst Bid Value', 'Worst Dollars Per Point', 'Biggest Overspends'];
const kind = (name) => (GOOD.some((p) => name.startsWith(p)) ? 'good' : BAD.some((p) => name.startsWith(p)) ? 'bad' : null);

const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const wmatch = (a, b) => a === b || (a.startsWith(b) && a.length - b.length <= 1) || (b.startsWith(a) && b.length - a.length <= 1);
/** The column that names the list ("Sleeper Factor" in "Sleeper Factor"), else Fantasy Points, else the first column. */
export function headline(list) {
  const nw = words(list.name);
  let best = null, bestN = 0;
  for (const c of list.cols) {
    const cw = words(c.k);
    if (cw.length && cw.every((w) => nw.some((x) => wmatch(x, w))) && cw.length > bestN) { best = c; bestN = cw.length; }
  }
  return best || list.cols.find((c) => c.k === 'Fantasy Points') || list.cols[0];
}

export function fmtStat(v, t) {
  if (v == null) return '--';
  if (typeof v === 'string') return v;
  switch (t) {
    case 'Score': case 'Factor': return v.toFixed(1);
    case 'Budget': return '$' + (Number.isInteger(v) ? v : v.toFixed(2));
    case 'Position': return 'pick ' + v;
    default: return String(v);
  }
}

const timesWord = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const joinNames = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

export default function mount(root) {
  const lists = D.hof || [];
  if (!lists.length) { root.append(h('p', { class: 'muted' }, 'No Hall of Fame lists in this export.')); return; }

  let cur = 0, played = false, io = null, tiles = [];
  const chipRow = h('div', { class: 'chips scroll hof-chips', role: 'group', 'aria-label': 'Hall of Fame list' });
  const chips = lists.map((l, i) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(i === cur) }, l.name);
    b.addEventListener('click', () => { if (i !== cur) { cur = i; sync(); render(true); } });
    chipRow.append(b);
    return b;
  });
  const sync = () => chips.forEach((b, i) => b.setAttribute('aria-pressed', String(i === cur)));

  const head = h('div', { class: 'panel-head' });
  const wall = h('ol', { class: 'hof-wall' });
  let line = h('ul');
  const panel = h('div', { class: 'panel' }, [head, h('div', { class: 'panel-body' }, [wall])]);
  const apps = h('div', { class: 'hof-apps' });
  root.append(chipRow, line, panel, apps);
  renderApps(apps, lists);

  function render(deal) {
    gsap.killTweensOf(tiles);
    hideTip();
    const list = lists[cur];
    const hl = headline(list);
    head.replaceChildren(h('span', {}, list.name), h('span', { class: 'hof-by-stat' }, `Ranked by ${hl.k.toLowerCase()}`));
    const games = list.games.slice(0, 10);
    tiles = games.map((x, i) => {
      const rank = i + 1;
      const g = game(x.g);
      const name = g ? g.n : 'Unknown game';
      const tile = h('button', { class: `hof-tile r${rank} ${rank === 1 ? 'big' : rank <= 3 ? 'mid' : 'small'}`, type: 'button', 'aria-label': `${rank}. ${name}, picked by ${x.by} in ${x.y}, ${hl.k} ${fmtStat(x.s[hl.k], hl.t)}` }, [
        h('span', { class: 'hof-cov', html: coverHtml(x.g, rank === 1 ? 320 : 200) + `<span class="hof-rank" aria-hidden="true">${rank}</span>` }),
        h('span', { class: 'hof-cap' }, [
          h('span', { class: 'hof-name' }, name),
          h('span', { class: 'hof-who' }, [h('i', { class: 'pdot', style: { '--c': color(x.by) } }), h('span', {}, x.by)]),
          h('span', { class: 'hof-yr' }, String(x.y)),
          h('span', { class: 'hof-stat' }, fmtStat(x.s[hl.k], hl.t)),
        ]),
      ]);
      bindTip(tile, () => gameTip(x.g, [
        ['Rank', `${rank} of ${games.length}`],
        ['Picked by', pname(x.by)],
        ['Season', x.y],
        ['Publisher', esc(x.pub)],
        ...list.cols.map((c) => [c.k, esc(fmtStat(x.s[c.k], c.t))]),
      ], name));
      return h('li', { class: `hof-slot r${rank}` }, tile);
    });
    wall.replaceChildren(...tiles);
    tiles = tiles.map((li) => li.firstChild);
    wall.setAttribute('aria-label', `${list.name}, top ${games.length}`);
    const nf = findings([mostOften(list)]);
    line.replaceWith(nf);
    line = nf;

    if (reducedMotion()) { played = true; return; }
    if (deal && played) dealIn();
    else if (!played) arm(); // tiles stay visible; dealIn() applies the start state when it begins
  }

  function arm() {
    if (io) io.disconnect();
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); io = null; dealIn(); } }, { threshold: 0.2 });
    io.observe(wall);
  }

  function dealIn() {
    played = true;
    const chip = chips[cur];
    // keep the chosen chip in sight inside its own scroller (no page scroll)
    chipRow.scrollTo({ left: chip.offsetLeft - chipRow.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
    gsap.set(tiles, { clearProps: 'transform,opacity' });
    const c = chip.getBoundingClientRect();
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    const order = [...tiles].reverse(); // rank 10 first, rank 1 last
    order.forEach((t, i) => {
      const r = t.getBoundingClientRect();
      const big = t.classList.contains('big');
      gsap.fromTo(t,
        { x: cx - (r.left + r.width / 2), y: cy - (r.top + r.height / 2), rotation: (i % 2 ? 1 : -1) * (6 + ((i * 37) % 9)), scale: big ? 0.2 : 0.3, opacity: 0 },
        { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: big ? 0.9 : 0.7, ease: big ? 'expo.out' : 'power3.out', delay: i * 0.07 + (big ? 0.12 : 0),
          onComplete: () => gsap.set(t, { clearProps: 'transform,opacity' }),
          onInterrupt: () => gsap.set(t, { clearProps: 'transform,opacity' }) });
    });
  }

  render(false);
}

export function mostOften(list) {
  const n = new Map();
  list.games.forEach((x) => n.set(x.by, (n.get(x.by) || 0) + 1));
  const max = Math.max(0, ...n.values());
  if (!max) return '';
  const L = `<b>${esc(list.name)}</b>`;
  if (max === 1) return `No player appears more than once in ${L}.`;
  const who = [...n].filter(([, v]) => v === max).map(([p]) => `<b>${esc(p)}</b>`);
  return who.length === 1
    ? `${who[0]} appears <span class="fig">${timesWord(max)}</span> in ${L}, more than any other player.`
    : `${joinNames(who)} appear <span class="fig">${timesWord(max)}</span> each in ${L}.`;
}

function renderApps(box, lists) {
  const cnt = Object.fromEntries(PLAYERS.map((p) => [p, { good: 0, bad: 0 }]));
  let nGood = 0, nBad = 0;
  for (const l of lists) {
    const k = kind(l.name);
    if (!k) continue;
    k === 'good' ? nGood++ : nBad++;
    for (const x of l.games) { (cnt[x.by] ||= { good: 0, bad: 0 })[k]++; }
  }
  const names = (k) => lists.filter((l) => kind(l.name) === k).map((l) => l.name).join(', ');
  const rows = Object.entries(cnt).sort((a, b) => (b[1].good - b[1].bad) - (a[1].good - a[1].bad) || b[1].good - a[1].good);
  const m = Math.max(1, ...rows.map(([, v]) => Math.max(v.good, v.bad)));
  const bar = (v, cls) => h('span', { class: 'hof-bar' }, [h('i', { class: cls, style: { '--w': `${(v / m) * 100}%` } }), h('b', {}, String(v))]);
  // every superlative names all tied players
  const tied = (val) => { const best = Math.max(...rows.map(([, v]) => val(v))); return { best, who: rows.filter(([, v]) => val(v) === best).map(([p]) => `<b>${esc(p)}</b>`) }; };
  const verb = (who, one, many) => (who.length === 1 ? one : many);
  const sent = [];
  const net = tied((v) => v.good - v.bad);
  const netWho = rows.filter(([, v]) => v.good - v.bad === net.best);
  if (netWho.length && netWho[0][1].good) {
    sent.push(netWho.length === 1
      ? `<b>${esc(netWho[0][0])}</b> has the best record: <span class="fig">${netWho[0][1].good}</span> good entries against ${netWho[0][1].bad} bad.`
      : `${joinNames(netWho.map(([p]) => `<b>${esc(p)}</b>`))} share the best record: <span class="fig">${net.best > 0 ? '+' : ''}${net.best}</span> good entries over bad.`);
  }
  const good = tied((v) => v.good);
  if (good.best) sent.push(`${joinNames(good.who)} ${verb(good.who, 'appears', 'appear')} most on the good lists: <span class="fig">${good.best}</span> times${good.who.length > 1 ? ' each' : ''}.`);
  const bad = tied((v) => v.bad);
  if (bad.best) sent.push(`${joinNames(bad.who)} ${verb(bad.who, 'appears', 'appear')} most on the bad lists: <span class="fig">${bad.best}</span> times${bad.who.length > 1 ? ' each' : ''}.`);
  const skip = names(null);
  box.replaceChildren(
    findings(sent, { plain: true }),
    h('div', { class: 'panel' }, [
      h('div', { class: 'panel-head' }, 'Hall of Fame appearances'),
      h('div', { class: 'panel-body flush' }, h('table', { class: 'fc-table hof-apptable' }, [
        h('thead', {}, h('tr', {}, [h('th', {}, 'Player'), h('th', {}, `Good lists (${nGood})`), h('th', {}, `Bad lists (${nBad})`)])),
        h('tbody', {}, rows.map(([p, v]) => h('tr', {}, [h('td', { html: pname(p) }), h('td', {}, bar(v.good, 'g')), h('td', {}, bar(v.bad, 'b'))]))),
      ])),
    ]),
    h('p', { class: 'note' }, `Lists are sorted into good and bad by their names${skip ? `; ${skip} is not counted` : ''}.`),
  );
}
