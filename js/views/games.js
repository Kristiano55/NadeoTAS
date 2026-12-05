import { fmtTotal, esc, pct } from '../format.js';
import { summarise } from '../data.js';
import { heading, progress, recordsTable, href, empty, series, seriesOf, seriesChip, SERIES, envIcon } from '../ui.js';
import { gameTiles } from './home.js';

function list(site) {
  return { title: 'Games', html: `<section class="wrap">
    ${heading('Games')}
    <p class="intro">${site.alt ? 'Completion counts every map in the sheet, including alt categories (No Cut, One Lap and others) and alternate runs.' : 'Completion counts the standard tracks of each game. Switch “Categories” at the top to All to include No Cut, One Lap and alternate runs.'}</p>
    <div class="wide-tiles">${gameTiles(site)}</div></section>` };
}

export function render(site, args, q, name) {
  if (name === 'games') return list(site);
  const g = site.gameById.get(args[0]);
  if (!g) return { title: 'Not found', html: `<section class="wrap notice"><h1>Game not found</h1>${empty('There is no game with that id.')}<p><a href="#/games">All games</a></p></section>` };
  const recs = site.records.filter((r) => r.game === g.id && r.counted);
  const s = summarise(recs);
  // sections in sheet order: (group, category), alternates last; groups made of lettered series (A, B, C...) split by series
  const byGroup = new Map();
  for (const r of recs) if (r.cat === 'Standard' && !r.alt) byGroup.set(r.group, [...(byGroup.get(r.group) || []), r]);
  const splits = new Set([...byGroup].filter(([, rs]) => {
    const letters = rs.map(seriesOf);
    const n = new Set(letters.filter(Boolean)).size;
    return n > 1 && rs.length / n >= 5 && letters.filter(Boolean).length >= 0.8 * rs.length; // only real series of 5+ maps
  }).map(([gr]) => gr));
  const ser = (r) => (r.cat === 'Standard' && !r.alt && splits.has(r.group) && seriesOf(r)) || '';
  const key = (r) => `${r.alt ? '~' : ''}${r.group}\u0000${r.cat}\u0000${ser(r)}`;
  const keys = [...new Set(recs.map(key))];
  const sections = keys.map((k) => {
    const [group, cat, s1] = k.replace(/^~/, '').split('\u0000');
    const rows = recs.filter((r) => key(r) === k);
    const ss = summarise(rows);
    const tm = g.id === 'tmnf' && s1;
    const title = tm ? `${s1} · ${SERIES[s1]}` : s1 ? `${group === 'Campaign' ? '' : `${group} · `}${s1} series` : r0Title(group, cat);
    const desc = g.groups[group];
    const envs = [...new Set(rows.map((r) => r.env).filter(Boolean))];
    const first = !s1 || recs.find((r) => r.group === group && ser(r)) === rows[0]; // group note only above its first series
    return `<section class="group${tm ? ` ser-${s1}` : ''}">
      <header class="group-head"><h2>${tm ? seriesChip(s1) : ''}${esc(title)}</h2>${envs.length ? `<span class="group-env">${envs.map((e) => envIcon(site, e)).join('')}</span>` : ''}
        <span class="group-stat">${rows.filter((r) => r.tas).length}/${rows.length} TASed${ss.total && ss.saved ? ` · −${fmtTotal(ss.saved)}` : ''}</span></header>
      ${desc && first ? `<p class="note">${esc(desc)}</p>` : ''}
      ${recordsTable(site, rows, { game: true })}</section>`;
  }).join('');
  const html = `<section class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/games">Games</a></nav>
    <header class="game-head"><h1>${esc(g.name)}</h1>
      <div class="lead-bar">${progress(s.done, s.total)}<span class="lead-pct">${s.done}/${s.total} · ${pct(s.done / s.total)}</span></div>
      <dl class="figures small">
        <div><dt>TAS total</dt><dd>${fmtTotal(s.tasSum)}</dd></div>
        <div><dt>RTA total</dt><dd>${fmtTotal(s.rtaSum)}</dd></div>
        <div><dt>Saved</dt><dd>${fmtTotal(s.saved)}</dd><dd class="sub">${pct(s.saved / s.rtaSum)}</dd></div>
      </dl>
      <p class="note">Totals cover counted maps that have both a TAS and an RTA time. <a href="${href.records({ game: g.id })}">Filter these maps</a></p>
    </header>
    ${sections}</section>`;
  return { html, title: g.short };
}

const r0Title = (group, cat) => (cat === 'Standard' ? group : group === 'Campaign' ? cat : `${group} · ${cat}`);
