// Entry point: loads the data once, then renders the view named by the URL hash.
import { load, setScope, markNew, loadDetails, search as find } from './data.js';
import { esc, fmtDate } from './format.js';
import { wire as wireInputs } from './inputs.js';
import { wireSort } from './ui.js';
import { attachSuggest, mix, playerItem, mapItem } from './suggest.js';
import * as home from './views/home.js';
import * as records from './views/records.js';
import * as map from './views/map.js';
import * as games from './views/games.js';
import * as players from './views/players.js';
import * as stats from './views/stats.js';
import * as search from './views/search.js';
import * as about from './views/about.js';
import * as checks from './views/checks.js';

// route -> [view, nav item]; views export render(site, args, query) and optionally mount(el, site, args, query)
const ROUTES = {
  '': [home, ''], records: [records, 'records'], map: [map, 'records'], games: [games, 'games'], game: [games, 'games'],
  players: [players, 'players'], player: [players, 'players'], stats: [stats, 'stats'], search: [search, ''], about: [about, 'about'], checks: [checks, 'about'],
};

const view = document.getElementById('view');
wireInputs(view);
wireSort(view);
let site;

function parse() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, ...args] = path.split('/').map(decodeURIComponent);
  return { name, args, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function render() {
  const { name, args, query } = parse();
  const [mod, nav] = ROUTES[name] || [];
  document.querySelectorAll('.nav a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === nav && !!mod));
  if (!mod) {
    view.innerHTML = `<section class="wrap notice"><h1>Page not found</h1><p>Nothing lives at <code>${esc(location.hash)}</code>. <a href="#/">Back to the overview</a>.</p></section>`;
    document.title = 'Page not found · Nadeo TAS';
    return;
  }
  const games = mod.needs?.(site, args); // per-game details (links, category times), fetched on first use
  if (games?.length) {
    const at = location.hash;
    loadDetails(site, games).then(() => { if (location.hash === at) show(mod, name, args, query); })
      .catch((err) => { view.innerHTML = `<section class="wrap notice" role="alert"><h1>This page could not be loaded</h1><p>${esc(err.message)} <a href="">Reload the page</a>.</p></section>`; });
    return;
  }
  show(mod, name, args, query);
}

function show(mod, name, args, query) {
  const out = mod.render(site, args, query, name);
  view.innerHTML = out.html;
  document.title = out.title ? `${out.title} · Nadeo TAS` : 'Nadeo TAS · Tool-assisted records on Nadeo tracks';
  mod.mount?.(view, site, args, query, name);
}

/** Keep the header search box in step with the page and send it to #/search. */
document.getElementById('site-search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = e.target.q.value.trim();
  if (q) location.hash = `#/search?${new URLSearchParams({ q })}`;
});
// suggestions under it: a few TASers, then maps; reads `site` each time (the Categories switch replaces it)
const siteBox = document.getElementById('q');
attachSuggest(siteBox, {
  label: 'TASers and maps',
  source: (q) => { if (!site) return []; const r = find(site, q, 8); return mix(r.players.map((p) => playerItem(p, q)), r.maps.map((m) => mapItem(site, m))); },
  onPick: (it) => { location.hash = it.href; siteBox.value = ''; siteBox.blur(); },
});

// Categories switch (Standard | All): Standard by default, remembered per browser
const ALT_KEY = 'nadeo.alt';
const scopeAll = document.querySelector('.scope input[value=all]');
document.querySelector('.scope').addEventListener('change', () => {
  try { localStorage.setItem(ALT_KEY, scopeAll.checked ? '1' : '0'); } catch { /* private mode: setting lasts this visit */ }
  if (site) { setScope(site, scopeAll.checked); render(); }
});

// Theme: night sea (default) or daytime beach, remembered per browser; index.html applies it before first paint
const themeBtn = document.getElementById('theme-btn');
const setTheme = (day) => {
  document.documentElement.toggleAttribute('data-theme', day);
  if (day) document.documentElement.dataset.theme = 'day';
  themeBtn.setAttribute('aria-pressed', String(day));
  themeBtn.title = day ? 'Night sea theme' : 'Daytime beach theme';
  document.querySelector('meta[name=theme-color]').content = day ? '#e2dccd' : '#0a1620';
};
setTheme(document.documentElement.dataset.theme === 'day');
// until the visitor picks a theme, follow the device's light/dark setting
matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
  try { if (localStorage.getItem('nadeo.theme')) return; } catch { /* no storage: just follow the device */ }
  setTheme(e.matches);
});
themeBtn.addEventListener('click', () => {
  const day = themeBtn.getAttribute('aria-pressed') !== 'true';
  setTheme(day);
  try { localStorage.setItem('nadeo.theme', day ? 'day' : 'night'); } catch { /* private mode: lasts this visit */ }
});

// Falling petals on or off (night theme only), remembered; index.html applies it before first paint
const petalBtn = document.getElementById('petal-btn');
const setPetals = (on) => {
  document.documentElement.toggleAttribute('data-petals', !on);
  if (!on) document.documentElement.dataset.petals = 'off';
  petalBtn.setAttribute('aria-pressed', String(on));
  petalBtn.title = `Turn falling petals ${on ? 'off' : 'on'}`;
};
setPetals(document.documentElement.dataset.petals !== 'off');
petalBtn.addEventListener('click', () => {
  const on = petalBtn.getAttribute('aria-pressed') !== 'true';
  setPetals(on);
  try { localStorage.setItem('nadeo.petals', on ? 'on' : 'off'); } catch { /* private mode: lasts this visit */ }
});

// "Skip to content": its #view address would be read as a page name, so move focus without following the link
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); view.focus(); });

let lastPath = null;
window.addEventListener('hashchange', () => {
  const path = location.hash.split('?')[0];
  render();
  if (path !== lastPath) { // new page: top, and move focus to it so screen readers read the new page; same page with new filters: stay put
    window.scrollTo(0, 0);
    if (!view.contains(document.activeElement)) view.focus({ preventScroll: true });
  }
  lastPath = path;
});

/** When the update job last ran (it checks the sheet and TMTAS every 4 h), from GitHub's public API. */
function lastChecked() {
  fetch('https://api.github.com/repos/Kristiano55/NadeoTAS/actions/workflows/update.yml/runs?status=success&per_page=1')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const t = Date.parse(j?.workflow_runs?.[0]?.updated_at);
      if (!t) return;
      const h = Math.round((Date.now() - t) / 36e5);
      const el = document.getElementById('checked');
      el.textContent = `Checked for updates ${h < 1 ? 'less than an hour' : h === 1 ? '1 hour' : `${h} hours`} ago.`;
      el.title = new Date(t).toLocaleString();
    })
    .catch(() => { /* offline or rate-limited: leave it out */ });
}

load()
  .then((s) => {
    site = s;
    let all = false;
    try { all = localStorage.getItem(ALT_KEY) === '1'; } catch { /* storage blocked: Standard */ }
    document.querySelector(`.scope input[value=${all ? 'all' : 'std'}]`).checked = true;
    setScope(site, all);
    // new since your last visit: compare with the TAS times saved on the previous visit
    const SEEN_KEY = 'nadeo.seen';
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(markNew(site, JSON.parse(localStorage.getItem(SEEN_KEY))))); } catch { markNew(site, null); }
    lastChecked();
    document.getElementById('sheet-link').href = s.sheetUrl;
    document.getElementById('as-of').textContent = fmtDate(s.asOf);
    lastPath = location.hash.split('?')[0];
    render();
  })
  .catch((err) => {
    view.innerHTML = `<section class="wrap notice" role="alert"><h1>The TASes could not be loaded</h1>
      <p>${esc(err.message)} Check your connection and <a href="">reload the page</a>.</p></section>`;
  });
