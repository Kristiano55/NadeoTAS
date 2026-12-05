import { esc, fmtDate } from '../format.js';
import { heading, ext } from '../ui.js';

export function render(site) {
  const html = `<section class="wrap prose">
    ${heading('About', '', 'h1')}
    <p>This site presents the community’s <strong>TAS TrackMania Nadeo</strong> spreadsheet: tool-assisted records on Nadeo’s own tracks, compared with the best real-time (RTA) runs. The spreadsheet is the source of truth. Nothing here is entered by hand.</p>

    <h3>Where the data comes from</h3>
    <ul>
      <li>${ext(site.sheetUrl, 'TAS TrackMania Nadeo')} (Google Sheets): one tab per game, plus the TMNF history tab. Records, authors, dates and links (video, replay, inputs, 3D viewer, TMX) are read from it.</li>
      <li>${ext('https://tmtas.exchange/', 'TMTAS Exchange')}: matched to sheet maps by their TMX id. Map pages link to it and point out uploads faster than the sheet. TMTAS account names are shown as they are and are not merged with sheet names.</li>
    </ul>
    <p>Both are read every four hours by a scheduled job, which also keeps a copy of each replay and inputs file so the site can serve them itself. The latest TAS shown was set on <b>${fmtDate(site.asOf)}</b>. When a TAS is replaced by a faster one, the update saves the old run, so every map builds up its own history from December 2026 on. Possible mistakes, runs missing from the sheet and dead links are listed under <a href="#/checks">Sheet checks</a>.</p>

    <h3>How things are counted</h3>
    <ul>
      <li><b>Standard view</b> (the default) counts only the standard tracks of each game. <b>All</b> (the Categories switch at the top) adds No Cut, One Lap, Two Laps, the TMNF NOseboost and No Uber runs and the “noteworthy alternate” runs to every page, total and leaderboard. The sheet’s Main tab counts standard tracks plus TMNF No Cut, which sits between the two.</li>
      <li><b>Time saved</b> is RTA minus TAS, on maps that have both. Stunt maps are scored in points, not time, and are left out of time totals.</li>
      <li><b>TASers</b>: a TAS by N people gives each of them 1 TAS, a contribution of 1/N and 1/N of its time saved. Names that differ only in capitals or surrounding spaces count as one TASer. Different names are never merged.</li>
    </ul>

    <h3>Credits</h3>
    <p>Spreadsheet maintained by ${site.maintainers.map(esc).join(', ')}. Records belong to the TASers credited on each map. The tool the sheet recommends for TAS is ${ext('https://donadigo.com/tminterface/', 'TMInterface')}.</p>
  </section>`;
  return { html, title: 'About' };
}
