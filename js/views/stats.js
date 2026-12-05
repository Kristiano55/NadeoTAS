import { fmtTotal, esc, fmtValue, pct, fmtNum } from '../format.js';
import { summarise, perYear, topPairs, savedPct, playerFor, SORTS } from '../data.js';
import { heading, bars, columns, href, people, recordsTable } from '../ui.js';

export function render(site, args, q) {
  const years = perYear(site.records);
  const byGame = site.games.map((g) => ({ g, s: summarise(site.records.filter((r) => r.game === g.id)) }));
  const biggest = site.records.filter((r) => r.counted && savedPct(r) != null).sort((a, b) => savedPct(b) - savedPct(a)).slice(0, 15);
  const pairs = topPairs(site, 10);
  const link = (n) => { const p = playerFor(site, n); return p ? `<a href="${href.player(p)}">${esc(n)}</a>` : esc(n); };

  const html = `<section class="wrap">
    ${heading('Statistics')}
    <p class="intro">${site.alt ? 'All maps, alt categories and alternate runs included.' : 'Standard tracks only. Switch “Categories” at the top to All to include the rest.'} Time saved is RTA minus TAS on maps that have both.</p>
    <div class="cols-2">
      <section>${heading('TASes by year')}
        ${columns(years, 'Current TASes, by the year they were set. Click a year to list its TASes. Older records have since been beaten, so early years look smaller.', { link: (y) => (y === q.year ? '#/stats' : `#/stats?year=${y}`), current: q.year })}</section>
      <section>${heading('Completion by game')}
        ${bars(byGame.map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.done / s.total, `${pct(s.done / s.total, 0)}`]), { max: 1 })}</section>
    </div>
    ${yearList(site, q.year)}
    <div class="cols-2">
      <section>${heading('Time saved by game')}
        ${bars(byGame.filter(({ s }) => s.saved > 0).sort((a, b) => b.s.saved - a.s.saved).map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.saved, fmtTotal(s.saved)]))}</section>
      <section>${heading('Most frequent partnerships')}
        <ol class="kv ranked">${pairs.map(([a, b, n]) => `<li><span>${link(a)} <span class="amp">+</span> ${link(b)}</span><span>${n}</span></li>`).join('')}</ol></section>
    </div>
    <section>${heading('Largest savings', `<a class="more" href="${href.records({ sort: 'pct' })}">All, by % saved</a>`)}
      <div class="table-wrap"><table class="plain">
        <thead><tr><th scope="col">Map</th><th scope="col" class="c-num">TAS</th><th scope="col" class="c-num">RTA</th><th scope="col" class="c-num">Saved</th><th scope="col">TAS by</th></tr></thead>
        <tbody>${biggest.map((r) => `<tr><td><a href="${href.map(r)}">${esc(r.name)}</a> <small class="muted">${esc(site.gameById.get(r.game).short)}</small></td>
          <td class="c-num">${fmtValue(r.tas.v, r.kind)}</td><td class="c-num">${fmtValue(r.rta.v, r.kind)}</td>
          <td class="c-num"><b>${pct(savedPct(r))}</b></td><td>${people(site, r.tas.by)}</td></tr>`).join('')}</tbody></table></div></section>
    <p class="note">${fmtNum(site.records.filter((r) => r.counted && r.tas).length)} TASes across ${site.games.length} games.</p>
  </section>`;
  return { html, title: 'Statistics' };
}

/** TASes set in the clicked year, newest first. */
function yearList(site, year) {
  if (!/^\d{4}$/.test(year || '')) return '';
  const rows = site.records.filter((r) => r.counted && r.tas?.date?.startsWith(year)).sort(SORTS.recent);
  return `<section class="year-list" id="year-list">${heading(`TASes set in ${year}`, `<span class="aside">${fmtNum(rows.length)} · <a href="#/stats">Close</a></span>`)}
    ${recordsTable(site, rows, { empty: `No TASes from ${year} in this view.` })}</section>`;
}

export function mount(el, site, args, q) {
  // bring the new list into sight without hiding the chart that was just clicked
  const top = q.year && el.querySelector('#year-list')?.getBoundingClientRect().top;
  if (top > innerHeight - 160) scrollBy({ top: top - innerHeight * 0.45, behavior: 'smooth' });
}
