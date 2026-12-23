import { fmtTotal, esc, fmtNum, fmtDate, fmtValue, pct } from '../format.js';
import { playerFor, beatenRuns, perYear, summarise, savedPct, search, SORTS as SORT } from '../data.js';
import { heading, recordsTable, href, empty, gameName, columns, bars, envIcon, redraw } from '../ui.js';
import { attachSuggest, playerItem } from '../suggest.js';

const byShare = (k) => (a, b) => b[k] - a[k] || b.contrib - a.contrib || b.tases - a.tases;
const SORTS = {
  contrib: (a, b) => b.contrib - a.contrib || b.tases - a.tases,
  tases: (a, b) => b.tases - a.tases || b.contrib - a.contrib,
  saved: (a, b) => b.saved - a.saved,
  solo: byShare('solo'), s2: byShare('s2'), s3: byShare('s3'), s4: byShare('s4'),
};
const SHARES = ['solo', 's2', 's3', 's4'];
const SORT_LABELS = { contrib: 'Contribution', tases: 'TASes', saved: 'Time saved', solo: '1/1', s2: '1/2', s3: '1/3', s4: '1/4+' };
const SORT_TITLES = { solo: 'Solo TASes', s2: 'TASes shared by 2 TASers', s3: 'TASes shared by 3 TASers', s4: 'TASes shared by 4 or more TASers' };
const SORT_OPTIONS = { tases: 'TASes', contrib: 'Contribution', saved: 'Time saved', solo: 'Solo 1/1', s2: 'Shared 1/2', s3: 'Shared 1/3', s4: 'Shared 1/4+' };
const POD_LABELS = { solo: 'solo TASes', s2: '1/2 shares', s3: '1/3 shares', s4: '1/4+ shares' };

/** How many of a TASer's counted TASes they share with 0, 1, 2 or 3+ others (1/N of each, N = credited names). */
function shareCounts(rs) {
  const c = { solo: 0, s2: 0, s3: 0, s4: 0 };
  for (const r of rs) c[SHARES[Math.min(r.tas.by.length, 4) - 1]]++;
  return c;
}

/** Each player's counted runs, once per render: Map(player -> records), newest first. */
function runsByPlayer(site) {
  const out = new Map(site.players.map((p) => [p, []]));
  for (const r of site.records) {
    if (!r.counted || !r.tas) continue;
    for (const p of new Set(r.tas.by.map((n) => playerFor(site, n)).filter(Boolean))) out.get(p)?.push(r);
  }
  for (const rs of out.values()) rs.sort((a, b) => (b.tas.date || '').localeCompare(a.tas.date || ''));
  return out;
}

const years = (rs) => { const d = rs.map((r) => r.tas.date).filter(Boolean).sort(); return d.length ? [d[0].slice(0, 4), d[d.length - 1].slice(0, 4)] : null; };
const span = (y) => (!y ? '–' : y[0] === y[1] ? y[0] : `${y[0]}–${y[1].slice(2)}`);
const topGame = (p) => Object.entries(p.games).sort((a, b) => b[1] - a[1])[0]?.[0];

function list(site, q) {
  const sort = SORTS[q.sort] ? q.sort : 'contrib';
  const query = (q.q || '').toLowerCase();
  const runs = runsByPlayer(site);
  const st = new Map(site.players.map((p) => [p, { tases: p.tases, contrib: p.contrib, saved: p.saved, ...shareCounts(runs.get(p)) }]));
  const ranked = site.players.slice().sort((a, b) => SORTS[sort](st.get(a), st.get(b)));
  const rank = new Map(ranked.map((p, i) => [p, i + 1]));
  const rows = ranked.filter((p) => !query || [p.name, ...p.aka].some((n) => n.toLowerCase().includes(query)));
  const val = (p) => st.get(p)[sort];
  const top = Math.max(...ranked.map(val), 1);
  const shown = { contrib: (p) => fmtNum(p.contrib, 2), saved: (p) => fmtTotal(p.saved) }[sort] || ((p) => fmtNum(val(p)));
  const th = (k) => `<th scope="col" class="c-num${SHARES.includes(k) ? ' c-share' : ''}"${k === sort ? ' aria-sort="descending"' : ''}${SORT_TITLES[k] ? ` title="${SORT_TITLES[k]}"` : ''}><a href="#/players?${new URLSearchParams({ ...q, sort: k })}">${SORT_LABELS[k]}</a></th>`;
  const shareCell = (n) => (n ? `<td class="c-num c-share">${fmtNum(n)}</td>` : '<td class="c-num c-share zero">–</td>');
  const podium = query ? '' : `<ol class="podium">${ranked.slice(0, 3).map((p, i) => `<li class="pod pod-${i + 1}">
      <span class="pod-rank">${i + 1}</span>
      <a class="pod-name" href="${href.player(p)}">${esc(p.name)}</a>
      <span class="pod-val">${shown(p)} <small>${POD_LABELS[sort] || SORT_LABELS[sort].toLowerCase()}</small></span>
      <span class="pod-meta">${fmtNum(p.tases)} TASes · mostly ${gameName(site, topGame(p))} · ${span(years(runs.get(p)))}</span></li>`).join('')}</ol>`;
  const html = `<section class="wrap">
    ${heading('TASers', `<span class="aside">${fmtNum(site.players.length)} credited</span>`, 'h1')}
    <p class="intro">Every TASer credited on a current record. A TAS made by N people counts 1 TAS for each of them, a contribution of 1/N, and 1/N of its time saved against RTA. The 1/1 to 1/4+ columns split each TASer's TASes by that share, from solo runs to teams of four or more. Names that differ only in capitals or spaces are merged.</p>
    <div id="podium">${podium}</div>
    <form class="filters" id="pfilter" role="search"><label class="f-q"><span>Find a TASer</span><input type="search" name="q" value="${esc(q.q || '')}" autocomplete="off"></label>
      <label class="f-sort"><span>Sort by</span><select name="sort">${Object.entries(SORT_OPTIONS).map(([k, l]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label></form>
    <div id="results">${rows.length ? `<div class="table-wrap"><table class="board">
      <thead><tr><th scope="col" class="c-rank">#</th><th scope="col">TASer</th>${th('tases')}${th('contrib')}${th('saved')}${SHARES.map(th).join('')}<th scope="col" class="c-active">Active</th><th scope="col">Games</th></tr></thead>
      <tbody>${rows.map((p) => `<tr><td class="c-rank">${rank.get(p)}</td>
        <td class="c-who"><a href="${href.player(p)}">${esc(p.name)}</a><span class="share" aria-hidden="true"><span style="width:${(100 * val(p)) / top}%"></span></span></td>
        <td class="c-num">${fmtNum(p.tases)}</td><td class="c-num">${fmtNum(p.contrib, 2)}</td><td class="c-num">${fmtTotal(p.saved)}</td>
        ${SHARES.map((k) => shareCell(st.get(p)[k])).join('')}
        <td class="c-active">${span(years(runs.get(p)))}</td>
        <td class="c-games">${Object.entries(p.games).sort((a, b) => b[1] - a[1]).map(([g]) => gameName(site, g)).join(', ')}</td></tr>`).join('')}</tbody></table></div>` : empty('No TASer matches that name.')}</div>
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
  const beaten = beatenRuns(site).filter((r) => r.tas.by.some((n) => playerFor(site, n) === p));
  const all = summarise(site.records);
  const yr = years(counted);

  // TASes per year, every year of their career shown (empty ones too)
  const per = new Map(perYear(counted, beaten).map(([y, c, o]) => [y, [c, o]]));
  const ys = [...per.keys()];
  const yearRows = ys.length ? Array.from({ length: ys[ys.length - 1] - ys[0] + 1 }, (_, i) => { const y = String(+ys[0] + i); return [y, ...(per.get(y) || [0, 0])]; }) : [];

  const games = Object.entries(p.games).sort((a, b) => b[1] - a[1]);
  const envs = Object.entries(counted.reduce((m, r) => (r.env ? { ...m, [r.env]: (m[r.env] || 0) + 1 } : m), {})).sort((a, b) => b[1] - a[1]);
  const timed = counted.filter((r) => savedPct(r) != null);
  const best = timed.slice().sort((a, b) => savedPct(b) - savedPct(a))[0];
  const oldest = counted.filter((r) => r.tas.date).at(-1);
  const biggestTeam = counted.reduce((a, r) => (r.tas.by.length > (a?.tas.by.length || 1) ? r : a), null);
  const map = (r) => `<a href="${href.map(r)}">${gameName(site, r.game)} ${esc(r.name)}</a>`;
  const facts = [
    counted[0]?.tas.date && ['Latest TAS', fmtDate(counted[0].tas.date), map(counted[0])],
    oldest && ['Oldest record still standing', fmtDate(oldest.tas.date), map(oldest)],
    best && ['Biggest saving', pct(savedPct(best)), `${map(best)}: ${fmtValue(best.saved, 'time')} under RTA`],
    biggestTeam && ['Biggest team', `${biggestTeam.tas.by.length} TASers`, map(biggestTeam)],
  ].filter(Boolean);

  const html = `<section class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#/players">TASers</a></nav>
    <header class="player-head">
      <div class="pl-id">
        <span class="pl-rank" aria-label="Rank ${rank}"><small>Rank</small>${rank}</span>
        <div><h1>${esc(p.name)}</h1>
          <p class="pl-sub">${yr ? `Active ${yr[0] === yr[1] ? `in ${yr[0]}` : `${yr[0]}–${yr[1]}`}` : ''}${games[0] ? ` · mostly ${gameName(site, games[0][0])}` : ''}${p.partners[0] ? ` · most often with ${playerLink(site, p.partners[0][0])}` : ''}</p>
          ${p.aka.length ? `<p class="note">Also written ${p.aka.map((a) => `“${esc(a)}”`).join(', ')} in the sheet.</p>` : ''}</div>
      </div>
      <dl class="figures pl-figs">
        <div><dt>TASes</dt><dd>${fmtNum(p.tases)}</dd><dd class="sub">${fmtNum(solo)} solo · ${fmtNum(p.tases - solo)} in teams</dd></div>
        <div><dt>Contribution</dt><dd>${fmtNum(p.contrib, 2)}</dd><dd class="sub">${pct(p.contrib / Math.max(all.done, 1))} of all TASes</dd></div>
        <div><dt>Time saved</dt><dd>${fmtTotal(p.saved)}</dd><dd class="sub">${pct(p.saved / Math.max(all.saved, 1))} of all time saved</dd></div>
        <div><dt>Beaten since</dt><dd>${fmtNum(beaten.length)}</dd><dd class="sub">earlier records${beaten.length ? '' : ' known'}</dd></div>
      </dl>
    </header>

    <div class="cols-2">
      <section>${heading('TASes by year')}
        ${yearRows.length ? `${beaten.length ? '<p class="legend"><span><i></i>Current records</span><span><i class="x"></i>Beaten since</span></p>' : ''}
        ${columns(yearRows, 'Year each TAS was set.', { extraLabel: 'beaten since' })}` : empty('No dated TASes.')}</section>
      <section>${heading('Highlights')}
        <dl class="figures facts pl-facts">${facts.map(([t, v, sub]) => `<div><dt>${t}</dt><dd>${v}</dd><dd class="sub">${sub}</dd></div>`).join('')}</dl></section>
    </div>

    <div class="cols-3">
      <section>${heading('Games')}
        ${bars(games.map(([g, n]) => [`<a href="${href.records({ game: g, q: p.name })}">${gameName(site, g)}</a>`, n]))}</section>
      <section>${heading('Environments')}
        ${envs.length ? bars(envs.map(([e, n]) => [envIcon(site, e, true), n])) : empty('No environments listed for these maps.')}</section>
      <section>${heading('Partners')}
        ${p.partners.length ? bars(p.partners.map(([n, c]) => [playerLink(site, n), c])) : '<p class="note">Every one of these TASes is a solo run.</p>'}</section>
    </div>

    ${heading('TASes', `<span class="aside">${counted.length}</span>`)}
    ${recordsTable(site, counted, { empty: 'No TASes in standard categories.' })}
    ${hidden ? `<p class="note">${hidden} more ${hidden === 1 ? 'run' : 'runs'} in alt categories. Switch “Categories” at the top to All to include them.</p>` : ''}
    ${beaten.length ? `${heading('Records since beaten', `<span class="aside">${beaten.length}</span>`)}${recordsTable(site, beaten.sort(SORT.recent))}` : ''}
  </section>`;
  return { html, title: p.name };
}

const playerLink = (site, n) => { const o = playerFor(site, n); return o ? `<a href="${href.player(o)}">${esc(n)}</a>` : esc(n); };

export const render = (site, args, q, name) => (name === 'player' ? profile(site, args[0]) : list(site, q));

export function mount(el, site) {
  const form = el.querySelector('#pfilter');
  if (!form) return;
  let timer;
  form.addEventListener('submit', (e) => e.preventDefault());
  form.elements.sort.addEventListener('change', () => {
    clearTimeout(timer);
    const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
    if (form.q.value) q.q = form.q.value; else delete q.q;
    location.hash = `#/players?${new URLSearchParams({ ...q, sort: form.elements.sort.value })}`;
  });
  attachSuggest(form.q, {
    label: 'TASers',
    source: (q) => search(site, q, 8).players.map((p) => playerItem(p, q, '')),
    onPick: (it) => { clearTimeout(timer); location.hash = it.href; },
  });
  form.q.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!form.isConnected || !location.hash.startsWith('#/players')) return; // the visitor has already left this page
      const q = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
      if (form.q.value) q.q = form.q.value; else delete q.q;
      history.replaceState(null, '', `#/players${Object.keys(q).length ? '?' + new URLSearchParams(q) : ''}`);
      redraw(el, list(site, q).html, ['#podium', '#results']);
    }, 200);
  });
}
