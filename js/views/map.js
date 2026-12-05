import { esc, fmtValue, fmtTime, fmtDiff, fmtDate, pct } from '../format.js';
import { savedPct, tmtasAhead } from '../data.js';
import { heading, people, linkSet, ext, href, empty, gameName, series, seriesChip, SERIES, envIcon, viewerUrl, no3dReason } from '../ui.js';

const base = (name) => name.replace(/\s+\(.*\)$/, '').split(' - ')[0].replace(/ One Lap$/, '').trim();

function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/);
  return m && m[1];
}

function video(url) {
  const id = youtubeId(url);
  if (!id) return '';
  // Click-to-load: no third-party request until the visitor asks for the video.
  return `<figure class="video"><button type="button" class="video-facade" data-yt="${esc(id)}" aria-label="Play the TAS video">
    <img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">
    <span class="play">Play video</span></button></figure>`;
}

/** The TAS (and RTA) replay in BigBang1112's 3D viewer, embedded on request; the viewer allows framing. */
function viewer3d(r) {
  const runs = [['TAS', r.tas], ['RTA', r.rta]].filter(([, e]) => e && (viewerUrl(e.links) || no3dReason(e.links)))
    .map(([l, e]) => [l, viewerUrl(e.links), no3dReason(e.links)]);
  if (!runs.length) return '';
  const ok = runs.filter(([, u]) => u);
  return `<figure class="video viewer3d"><div class="v3d-facade">
      <p class="v3d-title">Watch the replay in 3D</p>
      <p class="v3d-note">Plays the stored replay file in <a href="https://3d.gbx.tools/" target="_blank" rel="noopener noreferrer">3D Gbx Tools</a> by BigBang1112, with free camera and inputs.</p>
      <p class="v3d-btns">${runs.map(([l, u, why]) => (u
        ? `<button type="button" class="button small${l === ok[0][0] ? ' primary' : ''}" data-v3d="${esc(u)}" data-label="${l}">${l} replay</button>`
        : `<button type="button" class="button small" disabled aria-describedby="no3d-${l}">${l} replay</button>`)).join('')}
        ${ok.length ? ext(ok[0][1], 'Open full screen') : ''}</p>
      ${runs.filter(([, u]) => !u).map(([l, , why]) => `<p class="v3d-why" id="no3d-${l}">${l} can’t be shown in 3D: ${esc(why)}.</p>`).join('')}
    </div></figure>`;
}

function ledger(site, r) {
  const side = (label, e, who) => `<div class="side">
    <p class="side-label">${label}</p>
    ${e ? `<p class="side-value">${fmtValue(e.v, r.kind)}</p>
      <p class="side-by">${who}</p><p class="side-date">${fmtDate(e.date)}</p>
      <p class="links">${linkSet(e.links, `${r.name} ${fmtValue(e.v, r.kind)} ${label}`)}</p>` : `<p class="side-value muted">–</p><p class="side-by muted">${label === 'TAS' ? 'No TAS yet' : 'No RTA record listed'}</p>`}
  </div>`;
  const p = savedPct(r);
  return `<div class="ledger">
    ${side('TAS', r.tas, r.tas ? people(site, r.tas.by) : '')}
    <div class="gap">${r.saved != null ? `<span class="gap-v">${fmtDiff(-r.saved)}</span><span class="gap-p">${p > 0 ? pct(p) + ' faster than RTA' : 'slower than RTA'}</span>` : r.kind === 'score' && r.tas && r.rta ? `<span class="gap-v">+${r.tas.v - r.rta.v}</span><span class="gap-p">points over RTA</span>` : ''}</div>
    ${side('RTA', r.rta, r.rta ? esc(r.rta.by) : '')}
  </div>`;
}

function tmtas(r) {
  if (!r.tmtas) return '';
  const ahead = tmtasAhead(r);
  return `<aside class="tmtas${ahead ? ' ahead' : ''}">
    <p><b>TMTAS Exchange</b> ${r.tmtas.v ? `best upload ${fmtTime(r.tmtas.v)} by ${esc(r.tmtas.by || 'unknown')}${r.tmtas.date ? `, latest upload ${fmtDate(r.tmtas.date)}` : ''}` : 'has this map but no runs yet'}.
    ${ahead ? '<br>This is faster than the record in the sheet and may not have been added yet.' : ''}</p>
    ${ext(r.tmtas.url, 'Open on TMTAS Exchange')}
  </aside>`;
}

// TMNF history categories that are not alt categories (the rest show only with alt categories on)
const STD_CATS = new Set(['Standard', 'Open', 'WR Route', 'RTA']); // Standard: runs this site logged
const inScope = (site, c) => site.alt || STD_CATS.has(c);

function cats(site, r) {
  const rows = Object.entries(r.cats || {}).filter(([c]) => inScope(site, c));
  if (!rows.length) return '';
  return `<section>${heading('Category records')}
    <table class="plain"><tbody>${rows.map(([c, v]) => `<tr><th scope="row">${esc(c)}</th>
      <td class="c-num">${fmtValue(v, r.kind)}</td><td class="muted">${esc(site.categoryDefs[c] || '')}</td></tr>`).join('')}</tbody></table></section>`;
}

/** Step chart of the fastest time over time, oldest left. No Cut runs are a separate ladder and are left out. */
function progressionChart(hist) {
  const pts = hist.filter((h) => h.date && !/no cut|-nc$/i.test(h.cat)).map((h) => [Date.parse(h.date), h.v]).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return '';
  const [x0, x1] = [pts[0][0], pts[pts.length - 1][0]];
  let best = Infinity;
  const steps = pts.map(([x, v]) => [x, (best = Math.min(best, v))]);
  const ys = steps.map((p) => p[1]);
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const X = (x) => 60 + (480 * (x - x0)) / (x1 - x0 || 1);
  const Y = (y) => 16 + (148 * (y - y0)) / (y1 - y0 || 1);
  let d = `M${X(steps[0][0])},${Y(steps[0][1])}`;
  for (const [x, y] of steps.slice(1)) d += `H${X(x)}V${Y(y)}`;
  const end = steps[steps.length - 1];
  return `<figure class="chart"><svg viewBox="0 0 600 196" role="img" aria-label="Fastest time went from ${fmtTime(y1)} to ${fmtTime(y0)}">
    <line x1="60" x2="540" y1="172" y2="172" class="axis"/>
    <path d="${d}" class="line"/>${steps.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="3"/>`).join('')}
    <text x="60" y="190">${new Date(x0).getFullYear()}</text><text x="540" y="190" text-anchor="end">${new Date(x1).getFullYear()}</text>
    <text x="52" y="${Y(y1) + 4}" text-anchor="end" class="lbl">${fmtTime(y1)}</text>
    <text x="${X(end[0]) + 8}" y="${Y(y0) + 4}" class="lbl best">${fmtTime(y0)}</text>
  </svg><figcaption>Fastest time over the years (No Cut runs excluded). The first point is the oldest run in the history.</figcaption></figure>`;
}

function history(site, r) {
  const hist = (r.history || []).filter((h) => inScope(site, h.cat));
  if (!hist.length) return '';
  return `<section>${heading('Progression', `<span class="aside">${r.logged ? `${hist.length} runs, earlier ones recorded by this site when they were beaten` : `${hist.length} runs in the sheet’s history, fastest first per category`}</span>`)}
    ${progressionChart(hist)}
    <div class="table-wrap"><table class="plain hist"><thead><tr><th scope="col">Date</th><th scope="col" class="c-num">Time</th><th scope="col">Category</th><th scope="col">By</th><th scope="col">Links</th></tr></thead>
    <tbody>${hist.map((h) => `<tr><td>${fmtDate(h.date)}</td><td class="c-num">${fmtTime(h.v)}</td><td>${esc(h.cat)}</td><td>${people(site, h.by)}</td><td class="links">${linkSet(h.links, `${r.name} ${fmtTime(h.v)} ${h.cat}`)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function related(site, r) {
  const b = base(r.name);
  const rel = site.records.filter((x) => x !== r && x.counted && x.game === r.game && base(x.name) === b);
  if (!rel.length) return '';
  return `<section>${heading('Same track, other runs')}
    <ul class="related">${rel.map((x) => `<li><a href="${href.map(x)}">${esc(x.name)}</a><span>${esc(x.alt ? 'Alternate run' : x.cat)}</span><span class="c-num">${x.tas ? fmtValue(x.tas.v, x.kind) : 'No TAS yet'}</span></li>`).join('')}</ul></section>`;
}

export function render(site, args) {
  const r = site.recordById.get(args.join('/'));
  if (!r) return { html: `<section class="wrap notice"><h1>Map not found</h1>${empty('This map is not in the sheet. It may have been renamed in the sheet.')}<p><a href="#/records">Browse all TASes</a></p></section>`, title: 'Map not found' };
  const g = site.gameById.get(r.game);
  const html = `<article class="wrap map-page${series(r) ? ` ser-${series(r)}` : ''}">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${href.game(r.game)}">${gameName(site, r.game)}</a><span>${esc(r.alt ? 'Alternate runs' : r.group)}</span></nav>
    <header class="map-head${g.cover ? ' has-cover' : ''}">${g.cover ? `<span class="head-cover" style="background-image:url('${esc(g.cover.path)}')"></span>` : ''}
      <h1>${seriesChip(series(r), ' big')}${esc(r.name)}</h1>
      <p class="tags">${[g.name, series(r) && `${SERIES[series(r)]} series`, r.cat !== 'Standard' && r.cat, r.alt && 'Alternate run', r.kind === 'score' && 'Stunt score'].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('')}${r.env ? `<span>${envIcon(site, r.env, true)}</span>` : ''}</p>
      ${r.tmx ? `<p class="map-links">${ext(r.tmx, 'Track on TMX')}</p>` : ''}
    </header>
    ${ledger(site, r)}
    <div class="media">${r.tas ? video(r.tas.links.video) : ''}${viewer3d(r)}</div>
    ${tmtas(r)}
    ${cats(site, r)}
    ${history(site, r)}
    ${related(site, r)}
  </article>`;
  return { html, title: r.name };
}

export function mount(el) {
  el.querySelector('.viewer3d')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v3d]');
    if (b) open3d(b.dataset.v3d, `${b.dataset.label} replay in 3D`);
  });
  el.querySelector('.video-facade')?.addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.yt;
    e.currentTarget.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1" title="TAS video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  });
}

/** The 3D viewer in a large pop-up (most of the screen, page still visible around it). Esc, the close button
 * or a click outside closes it; the viewer is removed on close so it stops playing. */
function open3d(src, title) {
  const d = document.createElement('dialog');
  d.className = 'v3d-dialog';
  d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="v3d-bar"><p>${esc(title)}</p>
      <a class="ext" href="${esc(src)}" target="_blank" rel="noopener noreferrer">Open in a new tab</a>
      <button type="button" class="button small" data-close>Close</button></div>
    <iframe src="${esc(src)}" title="${esc(title)}" allow="fullscreen; gamepad" allowfullscreen></iframe>`;
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  d.querySelector('[data-close]').focus();
}

/** Map pages need their game's links and category times (see loadDetails). */
export const needs = (site, args) => (site.gameById.has(args[0]) ? [args[0]] : []);
