import { esc, fmtNum } from '../format.js';
import { filterRecords } from '../data.js';
import { recordsTable, heading } from '../ui.js';

const PAGE = 100;
const STATUSES = { '': 'Any status', tased: 'Has a TAS', open: 'No TAS yet', video: 'Has a video', tmtas: 'Faster upload on TMTAS' };
const SORT_LABELS = { sheet: 'Sheet order', recent: 'Newest first', saved: 'Most time saved', pct: 'Biggest % saved' };

const options = (map, cur) => Object.entries(map).map(([v, l]) => `<option value="${esc(v)}"${v === (cur || '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
const uniq = (xs) => [...new Set(xs)];

export function render(site, args, q) {
  const rows = filterRecords(site.records, q);
  const shown = Number(q.n) || PAGE;
  const scope = q.game ? site.records.filter((r) => r.game === q.game) : site.records;
  const games = Object.fromEntries([['', 'All games'], ...site.games.map((g) => [g.id, g.short])]);
  const cats = Object.fromEntries([['', 'All categories'], ...uniq(scope.map((r) => r.cat)).map((c) => [c, c])]);
  const groups = Object.fromEntries([['', 'All groups'], ...uniq(scope.filter((r) => !r.alt).map((r) => r.group)).map((g) => [g, g])]);

  const html = `<section class="wrap">
    ${heading('Records', '記録')}
    <form class="filters" id="filters" role="search" aria-label="Filter records">
      <label class="f-q"><span>Map or runner</span><input type="search" name="q" value="${esc(q.q || '')}" placeholder="e.g. A08, Kimura" autocomplete="off"></label>
      <label><span>Game</span><select name="game">${options(games, q.game)}</select></label>
      <label><span>Category</span><select name="cat">${options(cats, q.cat)}</select></label>
      <label><span>Group</span><select name="group">${options(groups, q.group)}</select></label>
      <label><span>Status</span><select name="status">${options(STATUSES, q.status)}</select></label>
      <label><span>Sort</span><select name="sort">${options(SORT_LABELS, q.sort || 'sheet')}</select></label>
      <label class="f-check"><input type="checkbox" name="alt" value="1"${q.alt === '1' ? ' checked' : ''}><span>Include alternate runs</span></label>
    </form>
    <p class="count" aria-live="polite"><b>${fmtNum(rows.length)}</b> ${rows.length === 1 ? 'map' : 'maps'}${Object.keys(q).some((k) => q[k] && k !== 'sort' && k !== 'n') ? ' · <a href="#/records">Clear filters</a>' : ''}</p>
    ${recordsTable(site, rows.slice(0, shown))}
    ${rows.length > shown ? `<p class="more-row"><a class="button" href="#/records?${new URLSearchParams({ ...q, n: shown + PAGE })}">Show ${Math.min(PAGE, rows.length - shown)} more</a></p>` : ''}
  </section>`;
  return { html, title: 'Records' };
}

export function mount(el) {
  const form = el.querySelector('#filters');
  let timer;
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
