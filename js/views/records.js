import { esc, fmtNum } from '../format.js';
import { filterRecords, search } from '../data.js';
import { recordsTable, heading } from '../ui.js';
import { attachSuggest, mapItem } from '../suggest.js';

const PAGE = 100;
const STATUSES = { '': 'Any status', tased: 'Has a TAS', open: 'No TAS yet', video: 'Has a video', tmtas: 'Faster upload on TMTAS', new: 'New since your last visit' };
const SORT_LABELS = { sheet: 'Sheet order', recent: 'Newest first', oldest: 'Longest unbeaten', saved: 'Most time saved', pct: 'Biggest % saved' };

const options = (map, cur) => Object.entries(map).map(([v, l]) => `<option value="${esc(v)}"${v === (cur || '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
const uniq = (xs) => [...new Set(xs)];

export function render(site, args, q) {
  const rows = filterRecords(site.records, q);
  const shown = Number(q.n) || PAGE;
  const scope = site.records.filter((r) => r.counted && (!q.game || r.game === q.game));
  const games = Object.fromEntries([['', 'All games'], ...site.games.map((g) => [g.id, g.short])]);
  const cats = Object.fromEntries([['', 'All categories'], ...uniq(scope.map((r) => r.cat)).map((c) => [c, c])]);
  const groups = Object.fromEntries([['', 'All groups'], ...uniq(scope.filter((r) => !r.alt).map((r) => r.group)).map((g) => [g, g])]);

  const html = `<section class="wrap">
    ${heading('TASes', '', 'h1')}
    <form class="filters" id="filters" role="search" aria-label="Filter TASes">
      <label class="f-q"><span>Map or TASer</span><input type="search" name="q" value="${esc(q.q || '')}" placeholder="e.g. A08, Kimura" autocomplete="off"></label>
      <label><span>Game</span><select name="game">${options(games, q.game)}</select></label>
      <label><span>Category</span><select name="cat">${options(cats, q.cat)}</select></label>
      <label><span>Group</span><select name="group">${options(groups, q.group)}</select></label>
      <label><span>Status</span><select name="status">${options(STATUSES, q.status)}</select></label>
      <label><span>Sort</span><select name="sort">${options(SORT_LABELS, q.sort || 'sheet')}</select></label>
    </form>
    <p class="count" aria-live="polite"><b>${fmtNum(rows.length)}</b> ${rows.length === 1 ? 'map' : 'maps'}${Object.keys(q).some((k) => q[k] && k !== 'sort' && k !== 'n') ? ' · <a href="#/records">Clear filters</a>' : ''}</p>
    ${recordsTable(site, rows.slice(0, shown), { sorted: q.sort, sortHref: (k) => `#/records?${new URLSearchParams(Object.fromEntries(Object.entries({ ...q, sort: k, n: '' }).filter(([, v]) => v)))}`, empty: !site.alt && q.cat && !cats[q.cat] ? `${q.cat} is an alt category. Switch “Categories” at the top to All to see these maps.` : undefined })}
    ${rows.length > shown ? `<p class="more-row"><a class="button" href="#/records?${new URLSearchParams({ ...q, n: shown + PAGE })}">Show ${Math.min(PAGE, rows.length - shown)} more</a></p>` : ''}
  </section>`;
  return { html, title: 'TASes' };
}

export function mount(el, site) {
  const form = el.querySelector('#filters');
  let timer;
  attachSuggest(form.q, {
    label: 'Maps',
    source: (q) => search(site, q, 8).maps.map((r) => mapItem(site, r)),
    onPick: (it) => { clearTimeout(timer); location.hash = it.href; },
  });
  const apply = () => {
    const data = Object.fromEntries([...new FormData(form)].filter(([, v]) => v !== ''));
    if (data.sort === 'sheet') delete data.sort;
    const next = `#/records${Object.keys(data).length ? '?' + new URLSearchParams(data) : ''}`;
    const focused = document.activeElement?.name;
    history.replaceState(null, '', next);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (focused) { // re-rendering replaces the form: give focus back where it was
      const f = document.querySelector(`#filters [name="${focused}"]`);
      f?.focus();
      if (f?.type === 'search') f.setSelectionRange(f.value.length, f.value.length);
    }
  };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'game') { form.cat.value = ''; form.group.value = ''; }
    apply();
  });
  form.addEventListener('input', (e) => { if (e.target.type === 'search') { clearTimeout(timer); timer = setTimeout(apply, 200); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
}
