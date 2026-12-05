import { fmtTotal, esc, fmtValue, pct, fmtNum, fmtDate } from '../format.js';
import { summarise, perYear, topPairs, savedPct, playerFor, SORTS, beatenRuns, funFacts } from '../data.js';
import { heading, bars, columns, href, people, recordsTable, unbeaten } from '../ui.js';

export function render(site, args, q) {
  const beaten = beatenRuns(site);
  const years = perYear(site.records, beaten);
  const byGame = site.games.map((g) => ({ g, s: summarise(site.records.filter((r) => r.game === g.id)) }));
  const biggest = site.records.filter((r) => r.counted && savedPct(r) != null).sort((a, b) => savedPct(b) - savedPct(a)).slice(0, 15);
  const pairs = topPairs(site, 10);
  const link = (n) => { const p = playerFor(site, n); return p ? `<a href="${href.player(p)}">${esc(n)}</a>` : esc(n); };

  const html = `<section class="wrap">
    ${heading('Statistics', '', 'h1')}
    <p class="intro">${site.alt ? 'All maps, alt categories and alternate runs included.' : 'Standard tracks only. Switch “Categories” at the top to All to include the rest.'} Time saved is RTA minus TAS on maps that have both.</p>
    <div class="cols-2">
      <section>${heading('TASes by year')}
        <p class="legend"><span><i></i>Current records</span><span><i class="x"></i>Beaten since</span></p>
        ${columns(years, `Every TAS that held a record, by the year it was set. Click a year to list them. Beaten runs come from the sheet’s TMNF history, which covers ${beatenMaps(site)}; for other maps only the current record is known.`, { link: (y) => (y === q.year ? '#/stats' : `#/stats?year=${y}`), current: q.year, extraLabel: 'beaten since' })}</section>
      <section>${heading('Completion by game')}
        ${bars(byGame.map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.done / s.total, `${pct(s.done / s.total, 0)}`]), { max: 1 })}</section>
    </div>
    ${yearList(site, q.year, beaten)}
    <div class="cols-2">
      <section>${heading('Time saved by game')}
        ${bars(byGame.filter(({ s }) => s.saved > 0).sort((a, b) => b.s.saved - a.s.saved).map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.saved, fmtTotal(s.saved)]))}</section>
      <section>${heading('Most frequent partnerships')}
        <ol class="kv ranked">${pairs.map(([a, b, n]) => `<li><span>${link(a)} <span class="amp">+</span> ${link(b)}</span><span>${n}</span></li>`).join('')}</ol></section>
    </div>
    ${facts(site, funFacts(site, beaten))}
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

/** Fun facts: a grid of one-liners, then the longest-standing records and the closest calls. */
function facts(site, f) {
  const map = (r) => `<a href="${href.map(r)}">${esc(site.gameById.get(r.game).short)} ${esc(r.name)}</a>`;
  const years = (d) => (Date.now() - Date.parse(d)) / 3.156e10;
  const cards = [
    f.oldest[0] && ['Longest-standing TAS', `${fmtNum(years(f.oldest[0].tas.date), 1)} years`, `${map(f.oldest[0])}, unbeaten since ${fmtDate(f.oldest[0].tas.date)}`],
    f.closest[0] && ['Closest to RTA', pct(savedPct(f.closest[0]), 2), `${map(f.closest[0])}: ${fmtValue(f.closest[0].saved, 'time')} faster than RTA`],
    f.shortest && ['Shortest TAS', fmtValue(f.shortest.tas.v, 'time'), map(f.shortest)],
    f.longest && ['Longest TAS', fmtValue(f.longest.tas.v, 'time'), map(f.longest)],
    f.rewritten && ['Most rewritten record', `${f.rewritten.n + 1} TASes`, `${map(f.rewritten.r)} held ${f.rewritten.n} records before the current one`],
    f.day && ['Busiest day', `${fmtNum(f.day.n)} TASes`, `set on ${fmtDate(f.day.date)}`],
    f.teamShare != null && ['Made by teams', pct(f.teamShare, 0), 'of current TASes have more than one TASer'],
    f.biggest && ['Biggest team', `${f.biggest.tas.by.length} TASers`, `${map(f.biggest)}: ${people(site, f.biggest.tas.by)}`],
  ].filter(Boolean);
  const list = (rows, val) => `<ol class="kv ranked">${rows.map((r) => `<li><span>${map(r)}</span><span>${val(r)}</span></li>`).join('')}</ol>`;
  return `<section>${heading('Fun facts')}
      <dl class="figures facts">${cards.map(([t, v, sub]) => `<div><dt>${t}</dt><dd>${v}</dd><dd class="sub">${sub}</dd></div>`).join('')}</dl></section>
    <div class="cols-2">
      <section>${heading('Longest-standing TASes', `<a class="more" href="${href.records({ sort: 'oldest' })}">All, longest unbeaten</a>`)}${list(f.oldest, (r) => `<span title="Set ${fmtDate(r.tas.date)}">${unbeaten(r.tas.date).replace(' unbeaten', '')}</span>`)}</section>
      <section>${heading('Closest calls', '<span class="aside">smallest % saved</span>')}${list(f.closest, (r) => pct(savedPct(r), 2))}</section>
    </div>`;
}

/** TASes set in the clicked year, newest first. */
function yearList(site, year, beaten) {
  if (!/^\d{4}$/.test(year || '')) return '';
  const rows = [...site.records.filter((r) => r.counted && r.tas?.date?.startsWith(year)), ...beaten.filter((b) => b.tas.date.startsWith(year))].sort(SORTS.recent);
  const nb = rows.filter((r) => r.beaten).length;
  return `<section class="year-list" id="year-list">${heading(`TASes set in ${year}`, `<span class="aside">${fmtNum(rows.length - nb)} current${nb ? ` + ${fmtNum(nb)} beaten since` : ''} · <a href="#/stats">Close</a></span>`)}
    ${recordsTable(site, rows, { empty: `No TASes from ${year} in this view.` })}</section>`;
}

export function mount(el, site, args, q) {
  // bring the new list into sight without hiding the chart that was just clicked
  const top = q.year && el.querySelector('#year-list')?.getBoundingClientRect().top;
  if (top > innerHeight - 160) scrollBy({ top: top - innerHeight * 0.45, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** "TMNF A01–A15": the maps whose history the sheet keeps. */
function beatenMaps(site) {
  const m = site.records.filter((r) => r.history?.length);
  return m.length ? `${site.gameById.get(m[0].game).short} ${m[0].name}–${m[m.length - 1].name}` : 'no maps yet';
}
