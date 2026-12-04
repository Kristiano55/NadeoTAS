import { fmtTotal, esc, fmtValue, pct, fmtNum } from '../format.js';
import { summarise, perYear, topPairs, savedPct, playerFor } from '../data.js';
import { heading, bars, columns, href, people } from '../ui.js';

export function render(site) {
  const years = perYear(site.records);
  const byGame = site.games.map((g) => ({ g, s: summarise(site.records.filter((r) => r.game === g.id)) }));
  const biggest = site.records.filter((r) => r.counted && savedPct(r) != null).sort((a, b) => savedPct(b) - savedPct(a)).slice(0, 15);
  const pairs = topPairs(site, 10);
  const link = (n) => { const p = playerFor(site, n); return p ? `<a href="${href.player(p)}">${esc(n)}</a>` : esc(n); };

  const html = `<section class="wrap">
    ${heading('Statistics', '統計')}
    <p class="intro">Counted maps only (standard tracks, plus TMNF No Cut). Time saved is RTA minus TAS on maps that have both.</p>
    <div class="cols-2">
      <section>${heading('Records by year', '年別')}
        ${columns(years, 'Current records, by the year they were set. Older records have since been beaten, so early years look smaller.')}</section>
      <section>${heading('Completion by game', '完成度')}
        ${bars(byGame.map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.done / s.total, `${pct(s.done / s.total, 0)}`]), { max: 1 })}</section>
    </div>
    <div class="cols-2">
      <section>${heading('Time saved by game', '短縮')}
        ${bars(byGame.filter(({ s }) => s.saved > 0).sort((a, b) => b.s.saved - a.s.saved).map(({ g, s }) => [`<a href="${href.game(g.id)}">${esc(g.short)}</a>`, s.saved, fmtTotal(s.saved)]))}</section>
      <section>${heading('Most frequent partnerships', '共作')}
        <ol class="kv ranked">${pairs.map(([a, b, n]) => `<li><span>${link(a)} <span class="amp">+</span> ${link(b)}</span><span>${n}</span></li>`).join('')}</ol></section>
    </div>
    <section>${heading('Largest savings', '最大短縮', `<a class="more" href="${href.records({ sort: 'pct' })}">All, by % saved</a>`)}
      <div class="table-wrap"><table class="plain">
        <thead><tr><th scope="col">Map</th><th scope="col" class="c-num">TAS</th><th scope="col" class="c-num">RTA</th><th scope="col" class="c-num">Saved</th><th scope="col">TAS by</th></tr></thead>
        <tbody>${biggest.map((r) => `<tr><td><a href="${href.map(r)}">${esc(r.name)}</a> <small class="muted">${esc(site.gameById.get(r.game).short)}</small></td>
          <td class="c-num">${fmtValue(r.tas.v, r.kind)}</td><td class="c-num">${fmtValue(r.rta.v, r.kind)}</td>
          <td class="c-num"><b>${pct(savedPct(r))}</b></td><td>${people(site, r.tas.by)}</td></tr>`).join('')}</tbody></table></div></section>
    <p class="note">${fmtNum(site.records.filter((r) => r.counted && r.tas).length)} counted TASes across ${site.games.length} games.</p>
  </section>`;
  return { html, title: 'Statistics' };
}
