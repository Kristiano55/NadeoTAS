import { fmtTotal, esc, fmtDate, fmtNum, pct } from '../format.js';
import { summarise, SORTS } from '../data.js';
import { heading, progress, recordsTable, href, ext } from '../ui.js';

/** The game menu: one square tile per game, its picture (a track screenshot from TMX) behind it. */
export function gameTiles(site) {
  return `<ul class="tiles">${site.games.map((g) => {
    const s = summarise(site.records.filter((r) => r.game === g.id));
    return `<li><a class="tile${g.cover ? '' : ' no-cover'}" href="${href.game(g.id)}" aria-label="${esc(g.name)}: ${s.done} of ${s.total} tracks have a TAS"${g.cover ? ` title="Picture: ${esc(g.cover.map)} on TMX"` : ''}>
      ${g.cover ? `<span class="t-img" style="background-image:url('${esc(g.cover.path)}')"></span>` : ''}
      <span class="t-short">${esc(g.short)}</span>
      <span class="t-name">${esc(g.name)}</span>
      <span class="t-foot"><span class="t-count"><b>${s.done}</b>/${s.total}</span>${s.saved ? `<span class="t-saved">−${fmtTotal(s.saved)}</span>` : ''}</span>
      ${progress(s.done, s.total)}
    </a></li>`;
  }).join('')}</ul>`;
}

export function render(site) {
  const all = summarise(site.records);
  const year = site.asOf?.slice(0, 4);
  const thisYear = site.records.filter((r) => r.counted && r.tas?.date?.startsWith(year)).length;
  const latest = site.records.filter((r) => r.tas?.date && r.counted).sort(SORTS.recent).slice(0, 12);
  const topTasers = site.players.slice(0, 8);
  const fresh = site.records.filter((r) => r.isNew && r.counted).length;

  const html = `
  <section class="lead wrap hero">
    <div class="hero-text">
    <p class="kicker">Tool-assisted records on Nadeo’s own tracks, from TrackMania Original to TrackMania²</p>
    <h1><span class="big">${fmtNum(all.done)}</span> of ${fmtNum(all.total)} tracks have a TAS</h1>
    <div class="lead-bar">${progress(all.done, all.total)}<span class="lead-pct">${pct(all.done / all.total)}</span></div>
    <dl class="figures">
      <div><dt>Saved against RTA</dt><dd>${fmtTotal(all.saved)}</dd><dd class="sub">${fmtTotal(all.tasSum)} TAS vs ${fmtTotal(all.rtaSum)} RTA</dd></div>
      <div><dt>Credited TASers</dt><dd>${fmtNum(site.players.length)}</dd></div>
      <div><dt>TASes set in ${esc(year)}</dt><dd>${fmtNum(thisYear)}</dd></div>
      <div><dt>Latest TAS</dt><dd>${fmtDate(site.asOf)}</dd></div>
    </dl>
    </div>
    <nav class="menu" aria-labelledby="menu-h">
      <h2 class="menu-h" id="menu-h">Choose a game</h2>
      ${gameTiles(site)}
    </nav>
  </section>

  <section class="wrap split">
    <div>
      ${heading('Latest TASes', `<span class="aside">${fresh ? `<a class="new-link" href="${href.records({ status: 'new', sort: 'recent' })}">${fmtNum(fresh)} new since your last visit</a> · ` : ''}<a class="more" href="${href.records({ sort: 'recent' })}">All TASes</a></span>`)}
      ${recordsTable(site, latest)}
    </div>
  </section>

  <section class="wrap cols-2">
    <div>
      ${heading('Top TASers', `<a class="more" href="#/players">Leaderboard</a>`)}
      <ol class="mini-board">${topTasers.map((p) => `<li><a href="${href.player(p)}">${esc(p.name)}</a><span>${fmtNum(p.tases)} TASes</span><span>${fmtNum(p.contrib, 2)}</span></li>`).join('')}</ol>
      <p class="note">Ranked by contribution: each TAS counts 1 ÷ number of authors.</p>
    </div>
    <div>
      ${heading('Milestones')}
      <ol class="timeline">${site.milestones.map((m) => `<li class="${m.date ? '' : 'pending'}">
        <time>${m.date ? fmtDate(m.date) : 'Not yet'}</time>
        <span>${m.url ? ext(m.url, m.label) : esc(m.label)}</span></li>`).join('')}</ol>
    </div>
  </section>

  <section class="wrap band">
    <div>
      ${heading('Resources')}
      <ul class="resources">${site.resources.map((r) => `<li><span>${esc(r.label)}</span>${ext(r.url, r.text)}</li>`).join('')}
        <li><span>Source spreadsheet</span>${ext(site.sheetUrl, 'Google Sheets')}</li>
        <li><span>Replay archive</span>${ext('https://tmtas.exchange/', 'TMTAS Exchange')}</li></ul>
    </div>
  </section>`;
  return { html };
}
