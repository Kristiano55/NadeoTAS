# Nadeo TAS

A static website for the community spreadsheet **TAS TrackMania Nadeo**: tool-assisted records on every Nadeo track from TrackMania Original to TrackMania², compared with the best real-time runs, plus links to TMTAS Exchange.

No framework, no bundler and no runtime dependencies. GitHub Pages can serve the repository root as it is.

```
Google Sheet ─┐ scripts/sync.py  ┌─► data/raw/sheet/*.csv, links.json ─┐ scripts/build.py ┌─► data/site.json ─► index.html + js/ + css/
TMTAS API ────┘ (GitHub Actions) └─► data/raw/tmtas.json ──────────────┘ (tested)         │
```

## How the data stays current
`.github/workflows/update.yml` runs every 4 hours, and can be started by hand from the Actions tab:
1. `scripts/sync.py` downloads every sheet tab as CSV, the cell hyperlinks from the `.xlsx` export (video, replay, inputs and TMX links exist only as hyperlinks), and every Nadeo track on TMTAS Exchange. No credentials are needed because the sheet is link-viewable.
2. `scripts/build.py` turns `data/raw/` into `data/site.json`.
3. The tests run, including checks that the totals still match the sheet's Main tab. If they fail, nothing is committed and the site keeps the last good data.
4. The job commits only when something actually changed.

To add or fix a record, edit the spreadsheet. The site picks it up on the next run.

If an update is blocked (failing tests, or the sheet suddenly lost more than 5% of its TASes or a quarter of a game's maps), the job opens one `data-health` issue assigned to Kristiano55 and closes it when a later run works. If the drop is real, start the workflow by hand with **Allow shrink** ticked.

Fixes that don't belong in the sheet go in `data/overrides.json` (merged TASer names, a map counted as standard or alternate, hidden maps). The Sheet checks page lists every one in use.

## Project layout
| Path | What it is |
|---|---|
| `index.html`, `css/site.css` | Page shell and the whole design system (tokens at the top of the CSS) |
| `js/main.js` | Loads the data and runs the hash router (`#/records`, `#/map/<game>/<map>`, `#/player/<id>`, …) |
| `js/data.js` | Pure data logic: summaries, filters, search, partnerships |
| `js/format.js` | Pure formatting: times, dates, escaping |
| `js/ui.js` | Shared HTML pieces: records table, charts, links |
| `js/views/*.js` | One file per page |
| `scripts/sync.py` | Raw download (needs `openpyxl`) |
| `scripts/build.py` | Raw → `data/site.json` (standard library only) |
| `data/config.json` | Sheet id, tab ids, games, which categories count |
| `data/overrides.json` | Hand fixes on top of the sheet |
| `data/raw/` | Exactly what the sources returned, committed so every change can be reviewed |
| `docs/ANALYSIS.md`, `docs/DESIGN.md` | Data analysis, and the design system and site plan |

## Develop
```bash
npm run build     # rebuild data/site.json from data/raw
npm test          # JS (node --test) and Python (unittest) tests
npm run test:browser  # opens the site in Chrome (npm install --no-save playwright first)
npm run serve     # http://localhost:8000
npm run sync      # re-download raw data (pip install openpyxl first)
```

## Adding a game tab
Add the tab's name and gid under `tabs` and an entry under `games` in `data/config.json`. The parser finds the columns from each section's header row (`TAS Record`, `RTA Record`), so a tab with the same layout needs no code changes.

## Hosting
In the repository's Settings → Pages, choose **Deploy from a branch**, select the branch and `/ (root)`. `.nojekyll` is included.
