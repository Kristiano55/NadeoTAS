// Loads data/site.json and derives what the views need. Everything except load() is pure.

export async function load(url = 'data/site.json') {
  if (globalThis.siteData) return index(await globalThis.siteData); // already started by index.html
  const res = await fetch(url, { cache: 'no-cache' }); // revalidate: a stale copy would not match freshly deployed code
  if (!res.ok) throw new Error(`Could not load the data (HTTP ${res.status}).`);
  return index(await res.json());
}

const detailsLoaded = new Map();
/** Fetches data/games/<game>.json once per game and merges it into the records (links, TMX and TMTAS details,
 * TMNF category times). Only map pages and the checks page need it, so a first visit skips it. */
export function loadDetails(site, games) {
  return Promise.all(games.map((g) => {
    if (!detailsLoaded.has(g)) {
      detailsLoaded.set(g, fetch(`data/games/${g}.json`, { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the ${g} details (HTTP ${r.status}).`))))
        .then((d) => mergeDetails(site, d))
        .catch((e) => { detailsLoaded.delete(g); throw e; }));
    }
    return detailsLoaded.get(g);
  }));
}

/** Puts a game's details back where the full build had them (mutating in place, so copies made by
 * beatenRuns see the links too). */
export function mergeDetails(site, details) {
  for (const [id, d] of Object.entries(details)) {
    const r = site.recordById.get(id);
    if (!r) continue;
    for (const k of ['tas', 'rta']) if (r[k] && d[k]) Object.assign(r[k].links ||= {}, d[k]);
    (d.history || []).forEach((links, i) => { if (r.history?.[i]) Object.assign(r.history[i].links ||= {}, links); });
    if (d.tmtas) Object.assign(r.tmtas ||= {}, d.tmtas);
    if (d.cats) r.cats = d.cats;
    if (d.tmx) r.tmx = d.tmx;
  }
}

/** Adds lookups to the raw site object. */
export function index(site) {
  site.playersStd = site.players;
  site.recordById = new Map(site.records.map((r) => [r.id, r]));
  site.gameById = new Map(site.games.map((g) => [g.id, g]));
  return setScope(site, false);
}

/** Standard categories only, as the site shows by default. */
export const isStandard = (r) => r.cat === 'Standard' && !r.alt;

/** Switch between standard-only and everything (alt categories and alternate runs); sets r.counted. */
export function setScope(site, alt) {
  site.alt = !!alt;
  for (const r of site.records) r.counted = site.alt || isStandard(r);
  site.players = (site.alt && site.playersAll) || site.playersStd;
  site.playerById = new Map(site.players.map((p) => [p.id, p]));
  site.playerByKey = new Map(site.players.flatMap((p) => [[p.key, p], ...p.aka.map((a) => [a.trim().toLowerCase(), p])]));  // aka: other spellings and data/overrides.json merges
  return site;
}

/** Share of the RTA time removed by the TAS (time maps only). */
export const savedPct = (r) => (r.saved != null && r.rta?.v ? r.saved / r.rta.v : null);

/** The player profile for a credited name, or undefined (alternate runs, unknown names). */
export const playerFor = (site, name) => site.playerByKey.get(name.trim().toLowerCase());

/** TMTAS has an upload more than 10 ms faster than the sheet's record (±10 ms is storage rounding). */
export const tmtasAhead = (r) =>
  !!(r.tmtas?.v && r.kind === 'time' && (r.tas ? r.tas.v - r.tmtas.v > 10 : true));

/** Completion and time saved over a set of records (only those in scope). */
export function summarise(records) {
  const counted = records.filter((r) => r.counted);
  const done = counted.filter((r) => r.tas);
  const timed = done.filter((r) => r.saved != null);
  const tasSum = timed.reduce((s, r) => s + r.tas.v, 0);
  const rtaSum = timed.reduce((s, r) => s + r.rta.v, 0);
  return { total: counted.length, done: done.length, saved: rtaSum - tasSum, tasSum, rtaSum };
}

const STATUS = {
  tased: (r) => !!r.tas,
  open: (r) => !r.tas,
  tmtas: tmtasAhead,
  video: (r) => !!r.tas?.links.video,
  new: (r) => !!r.isNew,
};

export const SORTS = {
  recent: (a, b) => (b.tas?.date || '').localeCompare(a.tas?.date || ''),
  saved: (a, b) => (b.saved ?? -Infinity) - (a.saved ?? -Infinity),
  pct: (a, b) => (savedPct(b) ?? -Infinity) - (savedPct(a) ?? -Infinity),
  // longest unbeaten first: oldest current TAS date; maps without a TAS and beaten runs go last
  oldest: (a, b) => (a.beaten || !a.tas?.date ? '9' : a.tas.date).localeCompare(b.beaten || !b.tas?.date ? '9' : b.tas.date),
  sheet: () => 0, // keep the sheet's own order
};

/** Filter + sort used by the Records view; `f` mirrors the URL query. */
export function filterRecords(records, f) {
  const q = (f.q || '').trim().toLowerCase();
  const out = records.filter((r) =>
    (!f.game || r.game === f.game) &&
    (!f.cat || r.cat === f.cat) &&
    (!f.group || r.group === f.group) &&
    r.counted &&
    (!f.status || STATUS[f.status]?.(r)) &&
    (!q || r.name.toLowerCase().includes(q) || r.tas?.by.some((a) => a.toLowerCase().includes(q))));
  return f.sort && SORTS[f.sort] ? out.slice().sort(SORTS[f.sort]) : out;
}

/** Search maps and players by name. */
export function search(site, query, limit = 50) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return { maps: [], players: [] };
  const score = (name) => (name.toLowerCase() === q ? 0 : name.toLowerCase().startsWith(q) ? 1 : 2);
  const maps = site.records.filter((r) => r.counted && r.name.toLowerCase().includes(q))
    .sort((a, b) => score(a.name) - score(b.name)).slice(0, limit);
  const players = site.players.filter((p) => [p.name, ...p.aka].some((n) => n.toLowerCase().includes(q)))
    .sort((a, b) => score(a.name) - score(b.name)).slice(0, limit);
  return { maps, players };
}

/** Per calendar year: [year, current records set that year, beaten runs set that year]. */
export function perYear(records, beaten = []) {
  const n = {};
  const add = (date, i) => { const y = date.slice(0, 4); (n[y] ||= [0, 0])[i]++; };
  for (const r of records) if (r.counted && r.tas?.date) add(r.tas.date, 0);
  for (const b of beaten) add(b.tas.date, 1);
  return Object.entries(n).sort(([a], [b]) => a.localeCompare(b)).map(([y, [c, o]]) => [y, c, o]);
}

const NO_CUT = /no cut|-nc$/i;
/** Earlier TASes that held a map's record when they were set and were beaten since. Only maps with a history
 * in the sheet have them (TMNF A01-A15). Returned shaped like records, with beaten: true.
 * The standard ladder is every TAS category except No Cut; with alt categories on, the No Cut ladder is added. */
export function beatenRuns(site) {
  const out = [];
  for (const r of site.records) {
    if (!r.counted || !r.history) continue;
    for (const nc of site.alt ? [false, true] : [false]) {
      const runs = r.history.filter((h) => h.date && !/^RTA/.test(h.cat) && NO_CUT.test(h.cat) === nc)
        .sort((a, b) => a.date.localeCompare(b.date) || b.v - a.v);
      const held = [];
      for (const h of runs) if (!held.length || h.v < held[held.length - 1].v) held.push(h);
      held.pop(); // the last one is the current record, already counted
      const rta = nc ? null : r.rta;
      for (const h of held) out.push({ ...r, tas: { v: h.v, by: h.by, date: h.date, links: h.links }, histCat: h.cat,
        saved: rta ? rta.v - h.v : null, tmtas: null, beaten: true });
    }
  }
  return out;
}

/** Most frequent co-author pairs over counted records. */
export function topPairs(site, limit = 10) {
  const n = new Map();
  for (const r of site.records) {
    if (!r.counted || !r.tas) continue;
    const by = [...new Set(r.tas.by.map((a) => playerFor(site, a)?.name || a))].sort();
    for (let i = 0; i < by.length; i++) for (let j = i + 1; j < by.length; j++) {
      const k = `${by[i]}\u0000${by[j]}`;
      n.set(k, (n.get(k) || 0) + 1);
    }
  }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k, c]) => [...k.split('\u0000'), c]);
}

/** Odd records for the Stats page's "Fun facts", over the records in scope plus their beaten runs. */
export function funFacts(site, beaten) {
  const tased = site.records.filter((r) => r.counted && r.tas);
  const timed = tased.filter((r) => r.kind === 'time' && r.tas.v > 0);
  const dated = tased.filter((r) => r.tas.date).sort((a, b) => a.tas.date.localeCompare(b.tas.date));
  const close = timed.filter((r) => savedPct(r) > 0).sort((a, b) => savedPct(a) - savedPct(b));
  const byLen = timed.slice().sort((a, b) => a.tas.v - b.tas.v);
  const count = (xs) => [...xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];
  const rewritten = count(beaten.map((b) => b.id));
  const day = count([...tased, ...beaten].map((r) => r.tas.date).filter(Boolean));
  const teams = tased.filter((r) => r.tas.by.length > 1);
  const biggest = tased.reduce((a, r) => (r.tas.by.length > (a?.tas.by.length || 0) ? r : a), null);
  return {
    oldest: dated.slice(0, 8), closest: close.slice(0, 8), shortest: byLen[0], longest: byLen[byLen.length - 1],
    rewritten: rewritten && { r: site.records.find((r) => r.id === rewritten[0]), n: rewritten[1] },
    day: day && { date: day[0], n: day[1] }, teamShare: tased.length ? teams.length / tased.length : null, biggest,
  };
}

/** "New since your last visit": records whose TAS differs from the snapshot saved on the previous visit.
 * `seen` is that snapshot ({id: time}, or null on a first visit, which marks nothing). Returns the new snapshot. */
export function markNew(site, seen) {
  const now = {};
  for (const r of site.records) {
    if (!r.tas) continue;
    now[r.id] = r.tas.v;
    r.isNew = !!seen && seen[r.id] !== r.tas.v;
  }
  return now;
}

/** Maps where TMTAS Exchange has a run the sheet doesn't: a faster one, or one on a map with no TAS listed. */
export const missingFromSheet = (site) => site.records.filter((r) => r.cat === 'Standard' && !r.alt && tmtasAhead(r)); // TMTAS keeps one best per map: compare it with the main run only
