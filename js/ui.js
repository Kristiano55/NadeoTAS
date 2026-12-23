// Shared HTML building blocks. Every outside string goes through esc().
import { esc, fmtValue, fmtDiff, fmtDate, pct, fmtNum, daysSince } from './format.js';
import { savedPct, playerFor, tmtasAhead } from './data.js';

export const href = {
  map: (r) => `#/map/${r.id}`,
  player: (p) => `#/player/${encodeURIComponent(p.id)}`,
  game: (g) => `#/game/${g}`,
  records: (q) => `#/records${q && Object.keys(q).length ? '?' + new URLSearchParams(q) : ''}`,
};

export const ext = (url, label, cls = '') =>
  `<a class="ext ${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

/** Section heading; level 'h1' for the one page title (styled the same as an h2 section head). */
export const heading = (title, aside = '', level = 'h2') =>
  `<header class="sec-head"><${level}>${esc(title)}</${level}>${aside}</header>`;

export const progress = (done, total) =>
  `<span class="rule-bar" role="img" aria-label="${done} of ${total}"><span style="width:${total ? (100 * done) / total : 0}%"></span></span>`;

/** Author names, each linked to a profile when one exists. */
export function people(site, names) {
  if (!names?.length) return '<span class="muted">–</span>';
  return names.map((n) => {
    const p = playerFor(site, n);
    return p ? `<a href="${href.player(p)}">${esc(n)}</a>` : esc(n);
  }).join('<span class="amp"> + </span>');
}

const LINK_LABELS = { video: 'Video', replay: 'Replay', inputs: 'Inputs', viewer: '3D' };

/** BigBang1112's 3D replay viewer (3d.gbx.tools). It loads a replay from any URL that allows cross-origin reads,
 * which GitHub Pages does, so our stored copy works for every mirrored replay; else the sheet's own viewer link. */
export const viewerUrl = (links = {}) => (links.replayFile
  ? `https://3d.gbx.tools/view/replay?url=${encodeURIComponent(new URL(links.replayFile, globalThis.location?.href || 'https://example.invalid/').href)}`
  : links.replayDead ? null // the sheet's viewer link points at the same file, which is gone
    : links.viewer || null);

/** Why a run with a replay link can't open in 3D (null when it can, or when it has no replay at all). */
export const no3dReason = (links = {}) => (!links.replay || viewerUrl(links) ? null
  : links.replayDead ? 'the replay file was removed from its host'
    : 'the replay is not stored on this site, and its host does not allow direct loading');

/** Links of a TAS (or RTA) entry. Stored inputs open in a panel with a Copy button (js/inputs.js);
 * stored replays download from this site; everything else links out. */
export const linkSet = (links = {}, label = '') =>
  Object.entries(LINK_LABELS).filter(([k]) => (k === 'viewer' ? viewerUrl(links) : links[k])).map(([k, l]) => {
    if (k === 'viewer') return ext(viewerUrl(links), l);
    const own = links[`${k}File`];
    if (own && k === 'inputs') return `<button type="button" class="link-btn" data-inputs="${esc(own)}" data-label="${esc(label)}" aria-expanded="false">${l}</button>`;
    if (own) return `<a class="own" href="${esc(own)}" download title="Stored copy. Original: ${esc(links[k])}">${l}</a>`;
    if (links[`${k}Dead`]) return `<span class="dead" title="The link in the sheet no longer works (the file was removed or made private)">${l} <small>gone</small></span>`;
    return ext(links[k], l);
  }).join('');

/** TMNF's colour series: A white, B green, C blue, D red, E black (TMNF only). */
export const SERIES = { A: 'White', B: 'Green', C: 'Blue', D: 'Red', E: 'Black' };
export const series = (r) => (r.game === 'tmnf' && /^[A-E]\d/.test(r.name) ? r.name[0] : null);
/** Series letter of any map from its name: A01, StadiumA1, Canyon B05, TMN Race C-4, StarBayE -> A/A/B/C/E. */
export const seriesOf = (r) => series(r) || r.name.match(/(?:^|[a-z\s-])([A-Z])-?\d{0,2}[a-z]?$/)?.[1] || null;

/** Environment icon (from TMX) with the name as tooltip; the name alone when there is no icon. */
export const envIcon = (site, env, withName = false) => {
  if (!env) return '';
  const src = site.envIcons?.[env];
  const ic = src ? `<img class="env-ic" src="${esc(src)}" alt="${withName ? '' : esc(env)}" title="${esc(env)}" width="16" height="16">` : '';
  return withName || !src ? `<span class="env">${ic}${esc(env)}</span>` : ic;
};

export const seriesChip = (s, big = '') => (s ? `<span class="chip chip-${s}${big}" role="img" aria-label="${SERIES[s]} series" title="${SERIES[s]} series"></span>` : '');

export const gameName = (site, id) => esc(site.gameById.get(id)?.short || id);

export function recordMeta(site, r) {
  const bits = [gameName(site, r.game)];
  if (r.env) bits.push(envIcon(site, r.env, true));
  if (r.group !== 'Campaign') bits.push(esc(r.group));
  if (r.cat !== 'Standard') bits.push(esc(r.cat));
  return bits.join(' · ');
}

/** "12 days unbeaten", "5 months unbeaten", "3.4 years unbeaten" */
export function unbeaten(iso) {
  const d = Math.max(0, daysSince(iso));
  const span = d < 60 ? `${d} ${d === 1 ? 'day' : 'days'}` : d < 730 ? `${Math.round(d / 30.44)} months` : `${(d / 365.25).toFixed(1)} years`;
  return `${span} unbeaten`;
}

const SORT_BY = { saved: ['time', 'Sort by time saved'], pct: ['%', 'Sort by % saved'] };

/** Sort control in the "vs RTA" header. With opts.sortHref(key) it links (the Records page sorts its whole
 * filtered list); otherwise buttons sort the rows in place (see wireSort). opts.sorted is the active key. */
function sortControl(opts) {
  return `<span class="sorts">${Object.entries(SORT_BY).map(([k, [label, aria]]) => {
    const on = opts.sorted === k;
    return opts.sortHref
      ? `<a href="${opts.sortHref(on ? '' : k)}" aria-label="${aria}"${on ? ' aria-current="true"' : ''}>${label}</a>`
      : `<button type="button" data-sort="${k}" aria-label="${aria}" aria-pressed="false">${label}</button>`;
  }).join('')}</span>`;
}

/** The main records table. opts.game hides the game column; opts.date shows the date first. */
export function recordsTable(site, rows, opts = {}) {
  if (!rows.length) return empty(opts.empty || 'No maps match these filters.');
  const body = rows.map((r) => {
    const p = savedPct(r);
    const cls = [r.tas ? '' : 'open', r.beaten ? 'beaten' : '', series(r) ? `ser ser-${series(r)}` : ''].join(' ').trim();
    const keys = (r.saved != null ? ` data-saved="${r.saved}" data-pct="${p}"` : '') + (r.tas?.date && !r.beaten ? ` data-age="${daysSince(r.tas.date)}"` : '');
    return `<tr${cls ? ` class="${cls}"` : ''}${keys}>
      <td class="c-map">${seriesChip(series(r))}<a class="map-name" href="${href.map(r)}">${esc(r.name)}</a>${opts.game ? (r.cat !== 'Standard' || r.alt || r.env ? `<small>${[r.env && envIcon(site, r.env, true), r.alt ? 'Alternate run' : r.cat !== 'Standard' && esc(r.cat)].filter(Boolean).join(' · ')}</small>` : '') : `<small>${recordMeta(site, r)}</small>`}</td>
      <td class="c-num c-tas">${r.tas ? fmtValue(r.tas.v, r.kind) : '<span class="muted">No TAS yet</span>'}${tmtasAhead(r) ? '<span class="flag" title="TMTAS Exchange has a faster upload">TMTAS</span>' : ''}${r.isNew && !r.beaten ? '<span class="flag new" title="Changed since your last visit">New</span>' : ''}${r.beaten ? `<span class="flag beaten" title="${esc(r.histCat)} run, beaten since">Beaten</span>` : ''}</td>
      <td class="c-num c-rta">${r.rta ? fmtValue(r.rta.v, r.kind) : '–'}</td>
      <td class="c-num c-saved">${r.saved != null ? `${fmtDiff(-r.saved)}<small>${pct(p)}</small>` : r.kind === 'score' && r.tas && r.rta ? `+${fmtNum(r.tas.v - r.rta.v)} pts` : '–'}</td>
      <td class="c-by">${r.tas ? people(site, r.tas.by) : ''}</td>
      <td class="c-date">${r.tas ? fmtDate(r.tas.date) : ''}${r.tas?.date && !r.beaten ? `<small>${unbeaten(r.tas.date)}</small>` : ''}</td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="records">
    <thead><tr><th scope="col">Map</th><th scope="col" class="c-num">TAS</th><th scope="col" class="c-num">RTA</th><th scope="col" class="c-num c-saved"${SORT_BY[opts.sorted] ? ' aria-sort="descending"' : ''}>vs RTA ${sortControl(opts)}</th><th scope="col">TAS by</th><th scope="col"${opts.sorted === 'oldest' ? ' aria-sort="ascending"' : ''}>Date ${ageControl(opts)}</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

/** "unbeaten" sort in the Date header: longest unbeaten first (a link on the Records page, a button elsewhere). */
function ageControl(opts) {
  const on = opts.sorted === 'oldest';
  return `<span class="sorts">${opts.sortHref
    ? `<a href="${opts.sortHref(on ? '' : 'oldest')}" aria-label="Sort by longest unbeaten"${on ? ' aria-current="true"' : ''}>unbeaten</a>`
    : '<button type="button" data-sort="age" aria-label="Sort by longest unbeaten" aria-pressed="false">unbeaten</button>'}</span>`;
}

const original = new WeakMap();
/** Sort buttons in any records table: most saved first; pressing the active one again restores the order. */
export function wireSort(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('table.records button[data-sort]');
    if (!b) return;
    const table = b.closest('table'), body = table.tBodies[0], th = b.closest('th');
    if (!original.has(body)) original.set(body, [...body.rows]);
    const on = b.getAttribute('aria-pressed') !== 'true';
    table.querySelectorAll('th button[data-sort]').forEach((x) => x.setAttribute('aria-pressed', String(x === b && on)));
    table.querySelectorAll('th[aria-sort]').forEach((x) => x.removeAttribute('aria-sort'));
    if (on) th.setAttribute('aria-sort', b.dataset.sort === 'age' ? 'ascending' : 'descending'); // age: oldest date first
    const key = (tr) => (tr.dataset[b.dataset.sort] != null ? Number(tr.dataset[b.dataset.sort]) : -Infinity);
    body.append(...(on ? [...body.rows].sort((x, y) => key(y) - key(x)) : original.get(body)));
  });
}

/** Redraws only the parts of a page matching `selectors` from its new HTML. Filter forms use it so the box being
 * typed in, its suggestions and a click already under way are left alone. */
export function redraw(el, html, selectors) {
  const next = document.createElement('template');
  next.innerHTML = html;
  for (const s of selectors) {
    const to = el.querySelector(s), from = next.content.querySelector(s), { value } = from;
    to.replaceChildren(...from.childNodes);
    if (value != null) to.value = value; // a <select> forgets its choice when its options move
  }
}

export const empty = (msg) => `<p class="empty">${esc(msg)}</p>`;

/** Horizontal bars; rows = [[labelHtml, value, valueText]]. */
export function bars(rows, { max } = {}) {
  const top = max ?? Math.max(...rows.map((r) => r[1]), 1);
  return `<div class="bars">${rows.map(([label, v, text]) => `
    <div class="bar-row"><span class="bar-label">${label}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${(100 * v) / top}%"></span></span>
      <span class="bar-val">${text ?? fmtNum(v)}</span></div>`).join('')}</div>`;
}

/** Vertical column chart for a time series; rows = [[label, value, extra?]], extra stacked on top in a lighter
 * shade (opts.extraLabel names it). With opts.link(label) each column is a link; opts.current marks the selected one. */
export function columns(rows, caption, opts = {}) {
  const top = Math.max(...rows.map((r) => r[1] + (r[2] || 0)), 1);
  const col = ([l, v, x = 0]) => {
    const tip = `${l}: ${fmtNum(v)}${x ? ` + ${fmtNum(x)} ${opts.extraLabel || ''}` : ''}`;
    const inner = `<span class="col-bar">${x ? `<span class="col-x" style="height:${(100 * x) / top}%"></span>` : ''}<span style="height:${(100 * v) / top}%"></span></span>
      <b>${fmtNum(v)}</b>${x ? `<small class="col-xn">+${fmtNum(x)}</small>` : ''}<span class="col-l">${esc(l)}</span>`;
    return opts.link
      ? `<a class="col" href="${opts.link(l)}"${String(l) === String(opts.current) ? ' aria-current="true"' : ''} aria-label="${esc(tip)}" title="${esc(tip)}">${inner}</a>`
      : `<span class="col" title="${esc(tip)}">${inner}</span>`;
  };
  return `<figure class="columns"><div class="cols">${rows.map(col).join('')}</div><figcaption>${esc(caption)}</figcaption></figure>`;
}
