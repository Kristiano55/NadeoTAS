import { fmtTotal, esc, pct } from '../format.js';
import { summarise } from '../data.js';
import { heading, progress, recordsTable, href, empty, series, seriesOf, seriesChip, SERIES, envIcon } from '../ui.js';
import { gameTiles } from './home.js';

function list(site) {
  return { title: 'Games', html: `<section class="wrap">
    ${heading('Games', '', 'h1')}
    <p class="intro">${site.alt ? 'Completion counts every map in the sheet, including alt categories (No Cut, One Lap and others) and alternate runs.' : 'Completion counts the standard tracks of each game. Switch “Categories” at the top to All to include No Cut, One Lap and alternate runs.'}</p>
    <div class="wide-tiles">${gameTiles(site)}</div></section>` };
}

export function render(site, args, q, name) {
  if (name === 'games') return list(site);
  const g = site.gameById.get(args[0]);
  if (!g) return { title: 'Not found', html: `<section class="wrap notice"><h1>Game not found</h1>${empty('There is no game with that id.')}<p><a href="#/games">All games</a></p></section>` };
  const all = site.records.filter((r) => r.game === g.id && r.counted);
  const s = summarise(all);
  // Environment filter: only for games whose maps mostly span several environments (TMUF, StarTrack, TM2)
  const envList = [...new Set(all.map((r) => r.env).filter(Boolean))];
  const hasEnvMenu = envList.length > 1 && all.filter((r) => r.env).length >= all.length / 2;
  const NONE = 'none';
  const picked = hasEnvMenu && q.env != null ? new Set(q.env.split(',').filter(Boolean)) : null; // null = everything
  const recs = picked ? all.filter((r) => picked.has(r.env || NONE)) : all;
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
    <header class="game-head${g.cover ? ' has-cover' : ''}">${g.cover ? `<span class="head-cover" style="background-image:url('${esc(g.cover.path)}')"></span>` : ''}
      <p class="eyebrow">${esc(g.short)}</p><h1>${esc(g.name)}</h1>
      <div class="lead-bar">${progress(s.done, s.total)}<span class="lead-pct">${s.done}/${s.total} · ${pct(s.done / s.total)}</span></div>
      <dl class="figures small">
        <div><dt>TAS total</dt><dd>${fmtTotal(s.tasSum)}</dd></div>
        <div><dt>RTA total</dt><dd>${fmtTotal(s.rtaSum)}</dd></div>
        <div><dt>Saved</dt><dd>${fmtTotal(s.saved)}</dd><dd class="sub">${pct(s.saved / s.rtaSum)}</dd></div>
      </dl>
      <p class="note">Totals cover counted maps that have both a TAS and an RTA time. <a href="${href.records({ game: g.id })}">Filter these maps</a></p>
    </header>
    ${hasEnvMenu ? `<div class="with-side">${envMenu(site, g, all, envList, picked, NONE)}<div class="side-main">${sections || empty('No maps in the ticked environments.')}</div></div>` : sections}</section>`;
  return { html, title: g.short };
}

function envMenu(site, g, all, envList, picked, NONE) {
  const opts = [...envList.map((e) => [e, envIcon(site, e, true)]), ...(all.some((r) => !r.env) ? [[NONE, '<span class="env">Other maps</span>']] : [])];
  const n = (e) => all.filter((r) => (r.env || NONE) === e).length;
  return `<aside class="env-menu" aria-labelledby="env-h"><form id="env-filter" role="group" aria-labelledby="env-h">
    <h2 id="env-h">Environments</h2>
    ${opts.map(([e, label]) => `<label><input type="checkbox" name="env" value="${esc(e)}"${!picked || picked.has(e) ? ' checked' : ''}>${label}<span class="env-n">${n(e)}</span></label>`).join('')}
    <p class="env-all"><button type="button" class="link-btn" data-env="all">All</button> · <button type="button" class="link-btn" data-env="none">None</button></p>
  </form></aside>`;
}

/** Ticking an environment rewrites ?env= in the URL (so the view can be shared) and re-renders. */
export function mount(el, site, args, q, name) {
  const form = el.querySelector('#env-filter');
  if (!form) return;
  const go = (vals) => {
    const all = [...form.env].map((i) => i.value);
    const qs = vals.length === all.length ? '' : `?${new URLSearchParams({ env: vals.join(',') })}`;
    const focused = document.activeElement?.closest('#env-filter') && document.activeElement.value;
    history.replaceState(null, '', `#/game/${args[0]}${qs}`);
    window.dispatchEvent(new HashChangeEvent('hashchange')); // re-render replaces the form: keep keyboard focus
    if (focused) el.querySelector(`#env-filter [value="${CSS.escape(focused)}"]`)?.focus();
  };
  form.addEventListener('change', () => go([...form.env].filter((i) => i.checked).map((i) => i.value)));
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-env]');
    if (b) go(b.dataset.env === 'all' ? [...form.env].map((i) => i.value) : []);
  });
}

const r0Title = (group, cat) => (cat === 'Standard' ? group : group === 'Campaign' ? cat : `${group} · ${cat}`);
