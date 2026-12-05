import { fmtTotal, esc, fmtNum } from '../format.js';
import { playerFor } from '../data.js';
import { heading, recordsTable, href, empty, gameName } from '../ui.js';

const SORTS = {
  contrib: (a, b) => b.contrib - a.contrib || b.tases - a.tases,
  tases: (a, b) => b.tases - a.tases || b.contrib - a.contrib,
  saved: (a, b) => b.saved - a.saved,
};
const SORT_LABELS = { contrib: 'Contribution', tases: 'TASes', saved: 'Time saved' };

function list(site, q) {
  const sort = SORTS[q.sort] ? q.sort : 'contrib';
  const query = (q.q || '').toLowerCase();
  const ranked = site.players.slice().sort(SORTS[sort]);
  const rank = new Map(ranked.map((p, i) => [p, i + 1]));
  const rows = ranked.filter((p) => !query || [p.name, ...p.aka].some((n) => n.toLowerCase().includes(query)));
  const th = (k) => `<th scope="col" class="c-num"${k === sort ? ' aria-sort="descending"' : ''}><a href="#/players?${new URLSearchParams({ ...q, sort: k })}">${SORT_LABELS[k]}</a></th>`;
  const html = `<section class="wrap">
    ${heading('TASers', '', 'h1')}
    <p class="intro">Every TASer credited on a current record. A TAS made by N people counts 1 TAS for each of them, a contribution of 1/N, and 1/N of its time saved against RTA. Names that differ only in capitals or spaces are merged.</p>
    <form class="filters" id="pfilter" role="search"><label class="f-q"><span>Find a TASer</span><input type="search" name="q" value="${esc(q.q || '')}" autocomplete="off"></label></form>
    ${rows.length ? `<div class="table-wrap"><table class="board">
      <thead><tr><th scope="col" class="c-rank">#</th><th scope="col">TASer</th>${th('tases')}${th('contrib')}${th('saved')}<th scope="col">Games</th></tr></thead>
      <tbody>${rows.map((p) => `<tr><td class="c-rank">${rank.get(p)}</td><td><a href="${href.player(p)}">${esc(p.name)}</a></td>
        <td class="c-num">${fmtNum(p.tases)}</td><td class="c-num">${fmtNum(p.contrib, 2)}</td><td class="c-num">${fmtTotal(p.saved)}</td>
        <td class="c-games">${Object.keys(p.games).map((g) => gameName(site, g)).join(', ')}</td></tr>`).join('')}</tbody></table></div>` : empty('No TASer matches that name.')}
  </section>`;
  return { html, title: 'TASers' };
}

function profile(site, id) {
  const p = site.playerById.get(id);
  if (!p) return { title: 'Not found', html: `<section class="wrap notice"><h1>TASer not found</h1>${empty(site.playersAll?.some((x) => x.id === id) ? 'This TASer only has runs in alt categories. Switch “Categories” at the top to All to see them.' : 'No TASer has that name in the current records.')}<p><a href="#/players">All TASers</a></p></section>` };
  const mine = site.records.filter((r) => r.tas?.by.some((n) => playerFor(site, n) === p));
  const counted = mine.filter((r) => r.counted).sort((a, b) => (b.tas.date || '').localeCompare(a.tas.date || ''));
  const hidden = mine.length - counted.length;
  const solo = counted.filter((r) => r.tas.by.length === 1).length;
  const rank = site.players.indexOf(p) + 1;
  const html = `<section class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/players">TASers</a></nav>
    <header class="player-head"><h1>${esc(p.name)}</h1>
      ${p.aka.length ? `<p class="note">Also written ${p.aka.map((a) => `“${esc(a)}”`).join(', ')} in the sheet.</p>` : ''}
      <dl class="figures small">
        <div><dt>Rank</dt><dd>${rank}</dd></div>
        <div><dt>TASes</dt><dd>${fmtNum(p.tases)}</dd><dd class="sub">${solo} solo</dd></div>
        <div><dt>Contribution</dt><dd>${fmtNum(p.contrib, 2)}</dd></div>
        <div><dt>Time saved</dt><dd>${fmtTotal(p.saved)}</dd></div>
      </dl></header>
    <div class="cols-2 narrow">
      <div>${heading('Games')}
        <ul class="kv">${Object.entries(p.games).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<li><a href="${href.records({ game: g, q: p.name })}">${gameName(site, g)}</a><span>${n}</span></li>`).join('')}</ul></div>
      <div>${heading('Most frequent partners')}
        ${p.partners.length ? `<ul class="kv">${p.partners.map(([n, c]) => { const o = playerFor(site, n); return `<li>${o ? `<a href="${href.player(o)}">${esc(n)}</a>` : esc(n)}<span>${c}</span></li>`; }).join('')}</ul>` : '<p class="note">All of these TASes are solo runs.</p>'}</div>
    </div>
    ${heading('TASes', `<span class="aside">${counted.length}</span>`)}
    ${recordsTable(site, counted, { empty: 'No TASes in standard categories.' })}
    ${hidden ? `<p class="note">${hidden} more ${hidden === 1 ? 'run' : 'runs'} in alt categories. Switch “Categories” at the top to All to include them.</p>` : ''}
  </section>`;
  return { html, title: p.name };
}

export const render = (site, args, q, name) => (name === 'player' ? profile(site, args[0]) : list(site, q));

export function mount(el) {
  const form = el.querySelector('#pfilter');
  if (!form) return;
  let timer;
  form.addEventListener('submit', (e) => e.preventDefault());
  form.q.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
      if (form.q.value) q.q = form.q.value; else delete q.q;
      history.replaceState(null, '', `#/players${Object.keys(q).length ? '?' + new URLSearchParams(q) : ''}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      const f = document.querySelector('#pfilter [name=q]');
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    }, 200);
  });
}
