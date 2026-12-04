import { fmtTotal, esc, fmtDate, fmtNum, pct } from '../format.js';
import { summarise, SORTS } from '../data.js';
import { heading, progress, recordsTable, href, ext } from '../ui.js';

export function gameRows(site) {
  return site.games.map((g) => {
    const s = summarise(site.records.filter((r) => r.game === g.id));
    return `<li class="game-row">
      <a href="${href.game(g.id)}"><span class="g-short">${esc(g.short)}</span><span class="g-name">${esc(g.name)}</span></a>
      ${progress(s.done, s.total)}
      <span class="g-count"><b>${s.done}</b>/${s.total}</span>
      <span class="g-saved" title="Time saved against RTA on maps with both records">${s.saved ? '−' + fmtTotal(s.saved) : '–'}</span>
    </li>`;
  }).join('');
}

export function render(site) {
  const all = summarise(site.records);
  const year = site.asOf?.slice(0, 4);
  const thisYear = site.records.filter((r) => r.counted && r.tas?.date?.startsWith(year)).length;
  const latest = site.records.filter((r) => r.tas?.date && !r.alt).sort(SORTS.recent).slice(0, 12);
  const topRunners = site.players.slice(0, 8);

  const html = `
  <section class="lead wrap">
    <p class="kicker">Tool-assisted records on Nadeo’s own tracks, from TrackMania Original to TrackMania²</p>
    <h1><span class="big">${fmtNum(all.done)}</span> of ${fmtNum(all.total)} tracks have a TAS</h1>
    <div class="lead-bar">${progress(all.done, all.total)}<span class="lead-pct">${pct(all.done / all.total)}</span></div>
    <dl class="figures">
      <div><dt>Saved against RTA</dt><dd>${fmtTotal(all.saved)}</dd><dd class="sub">${fmtTotal(all.tasSum)} TAS vs ${fmtTotal(all.rtaSum)} RTA</dd></div>
      <div><dt>Credited runners</dt><dd>${fmtNum(site.players.length)}</dd></div>
      <div><dt>Records set in ${esc(year)}</dt><dd>${fmtNum(thisYear)}</dd></div>
      <div><dt>Latest record</dt><dd>${fmtDate(site.asOf)}</dd></div>
    </dl>
  </section>

  <section class="wrap split">
    <div>
      ${heading('Latest records', '新記録', `<a class="more" href="${href.records({ sort: 'recent' })}">All records</a>`)}
      ${recordsTable(site, latest)}
    </div>
  </section>

  <section class="wrap cols-2">
    <div>
      ${heading('Games', '作品', `<a class="more" href="#/games">Details</a>`)}
      <ul class="game-list">${gameRows(site)}</ul>
    </div>
    <div>
      ${heading('Top runners', '走者', `<a class="more" href="#/players">Leaderboard</a>`)}
      <ol class="mini-board">${topRunners.map((p) => `<li><a href="${href.player(p)}">${esc(p.name)}</a><span>${fmtNum(p.tases)} TASes</span><span>${fmtNum(p.contrib, 2)}</span></li>`).join('')}</ol>
      <p class="note">Ranked by contribution: each TAS counts 1 ÷ number of authors.</p>
    </div>
  </section>

  <section class="wrap cols-2 band">
    <div>
      ${heading('Milestones', '節目')}
      <ol class="timeline">${site.milestones.map((m) => `<li class="${m.date ? '' : 'pending'}">
        <time>${m.date ? fmtDate(m.date) : 'Not yet'}</time>
        <span>${m.url ? ext(m.url, m.label) : esc(m.label)}</span></li>`).join('')}</ol>
    </div>
    <div>
      ${heading('Resources', '資料')}
      <ul class="resources">${site.resources.map((r) => `<li><span>${esc(r.label)}</span>${ext(r.url, r.text)}</li>`).join('')}
        <li><span>Source spreadsheet</span>${ext(site.sheetUrl, 'Google Sheets')}</li>
        <li><span>Replay archive</span>${ext('https://tmtas.exchange/', 'TMTAS Exchange')}</li></ul>
    </div>
  </section>`;
  return { html };
}
