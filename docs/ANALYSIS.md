# Technical analysis

Written before the site was built, from the data as synced on 4 December 2026. Numbers below come from `data/raw/` at that point.

## 1. Spreadsheet: structure and findings

**Which spreadsheet.** The workspace has one: *TAS TrackMania Nadeo* (`1R1N4mQk…RIY`), linked from the project. It is link-viewable, so its CSV and XLSX exports can be read without credentials. It has 19 tabs.

| Tab | What it is | Used? |
|---|---|---|
| `TMNF`, `TMN ESWC`, `TMN Remakes`, `TMUF`, `StarTrack`, `TMS`, `TMO`, `Demo/Beta`, `TM2` | One tab per game. Each is a stack of sections, and each section is an optional label row (`Pro Tracks:`), a header row, then one row per map. | **Yes: the source of truth** |
| `TMNF Hist.` | For each of the 65 TMNF maps, every past record (category, time, authors, date, links), newest first. Also the best time per category (Open, NOseboost, No Uber, WR Route, No Cut, RTA) with definitions. | Yes: history and categories |
| `Main` | Overview: per-game completion, player leaderboard, milestones, community links, badge thresholds. All computed by formulas. | Links and milestones only. Totals are recomputed and checked against it. |
| `TMNF List` | Chronological log of TMNF record events. The same events as `TMNF Hist.`, in another order. | No (duplicate) |
| `TAS List` | A flat copy of every map with its record, which `Main`'s formulas read. | No (duplicate). Used to check for drift. |
| `Calcs-Leaderboard`, `Calcs-%Saved` | Helper formulas behind `Main`. | No |
| `Sheet124` | An unnamed working copy that mixes ESWC and Remakes rows. | **No**: it duplicates other tabs |
| `Highlight` | "TAS of the Day" and "Undone TAS of the Day", one row each. | No: a snapshot, not a dataset |
| `Inputs` | Start trick input notes for 5 environments, free text. | No: reference text, not records |
| `E05` | Lap-by-lap breakdown of the E05 record. | No (possible later addition) |

**Columns in a game section.** `Nadeo Map | TAS Record | vs. RTA | Author(s) | Date | Links ×4 | … | RTA Record | Player | Date | Links ×2`. TM2 is shifted one column left, so the parser finds columns from the header row instead of fixed letters. The TAS links are, in order, video, replay (Drive), inputs (Pastebin or Discord) and a 3D viewer (3d.gbx.tools). The RTA links are video and replay. These are icon cells: the URLs exist only as hyperlinks, which the CSV export drops. They are read from the XLSX export (16,809 links).

**Entities.**
- *Map*: identified by game tab + displayed name. The name cell links to its TMX page (1,467 of 1,599 rows). That TMX id is the only stable key, and it is what links a map to TMTAS Exchange.
- *Category*: from the section header. `Nadeo Map` and `TMX Remix Map` are standard, plus `No Cut`, `One Lap`, `One Lap No Cut` and `Two Laps`. Sections labelled "Noteworthy alternate … runs" (33 rows) are alternative routes, not records.
- *Player*: free text, `A + B + C` for team runs. There are no ids.
- *Value*: times (`17.39`, `1:22.55`, `18:29.59`, 3 decimals on TM2) or **scores** on Stunt maps (47 rows, higher is better).

**Totals.** 1,599 rows: 1,566 records and 33 alternates. 1,179 rows have a TAS and 100 players are credited.

**Data quality.**
- `vs. RTA` agrees with RTA minus TAS on every row (0 mismatches).
- 4 TASes are slower than RTA (e.g. TMNF D05 No Cut, +0.20 s). These are kept as they are.
- 9 maps have no RTA record (`-` placeholders).
- Player names vary in spelling: `fabi`/`Fabi`, and `" Bice"` with a leading space. `Main` counts these as different players. The site merges names that differ only in case or spacing. It never merges different names, so `Kim`/`Kimura` and `faiby`/`fabi` stay separate because nothing in the data says they are the same person.
- Group labels sit in different columns in different tabs, and some labels are long notes ("No Cut Records are played on…"). The parser treats only short text rows to the left of the table as group names.
- `Main`'s Demo counter is inconsistent: it adds 3 One Lap TASes to the completed count (69) but leaves the 4 One Lap maps out of the total (113).
- Coverage: 86% of TASes have a video, 83% a replay, 28% inputs and 7% a 3D viewer link.

**What reproduces exactly.** Counting the standard maps of every game plus TMNF No Cut gives 94/101 TMNF, 106/121 ESWC, 110/120 Remakes, 255/266 TMUF, 133/147 StarTrack, 132/182 TMS, 111/159 TMO and 97/286 TM2, the same as `Main`. (The site itself defaults to standard maps only and offers an "Alt categories" switch that adds everything else; the Main rule is kept as a test against the sheet.) Demo comes out at 66/111 because of the inconsistency above. The overall total is **1,104 of 1,493** where `Main` says 1,107 of 1,495. The leaderboard uses the same method as `Main`: 1 TAS per credited run, a contribution of 1/N for N authors, and RTA minus TAS split N ways. It matches `Main` exactly for Kimura (329, 302.59, 19:12.28), DELETE_CLUB, Arkes and MidnightEuphoria. The few players that differ are the ones affected by spelling variants, or by `TAS List` lagging behind the game tabs.

**Interesting and reliable statistics.** Completion per game and set. Time saved against RTA, in total and as a percentage. Top percentage savings (E02 −78%, E04, D14). Records per year (57 in 2021, then 171, 177, 127, 291 and 356 in 2026). Most recent records. Player rankings and collaborations (who TASes with whom). TMNF record progression over time (254 historical entries).

**Public and excluded.** Everything shown is already public in a link-viewable sheet. The site leaves out the helper and Calcs tabs, `Sheet124` and the badge thresholds. It needs no personal data beyond player handles.

## 2. Reference repository (Kacky Reloaded Project)

**Data flow.** `scripts/update.mjs` gets maps and human WRs from Trackmania.io and TAS runs from TMTAS Exchange, and writes `data/*.json`. `scripts/gsheet_sync.mjs` reads tags and videos from a Google Sheet through its CSV export, with no credentials. A GitHub Actions workflow runs both every 30 minutes, commits only when the data changed, then bundles the site and deploys it to GitHub Pages. The front end is plain ES modules that load one prebuilt `data/site.json`.

**Identity.** Maps by number, Nadeo `uid` and TMX id. TMTAS tracks are tied to map numbers by matching the track name with a regex. Runs are keyed by TMTAS replay id, and players by display name.

**Updates and history.** TMTAS is read incrementally: one `/replays?minDate=` call, then only the maps that changed, with a full sweep once a day. WRs refresh oldest first under a rate-limit budget. Cursor state lives in the Actions cache, not in git, so commits are only real changes. History is thin: only the current WR and the current TMTAS runs are kept, and git history is the archive.

**Worth reusing.** The "sheet CSV export, no credentials" sync. Committing data only on change. One prebuilt JSON for the browser. Pure, tested data logic. `esc()` on every outside string. `data-action` event delegation. Self-describing URLs.

**Not worth copying.** The self-retriggering 30-minute loop with a gate job: this sheet changes a few times a day. Name-regex matching, since TMX ids are exact here. The esbuild bundle and cache-busting step, which this site's size doesn't need. Share pages, the sheet write-back feeds and the C# input extractor, which this sheet doesn't call for. The neon racing look.

## 3. TAS Exchange (tmtas.exchange)

Checked against its documentation at `tmtas.exchange/docs` and with live calls. Public GETs need no key, so nothing secret is involved.

- `GET /api/tracks?exchange=&amount=&fromResultIndex=`: tracks with `track_id`, `tmx_id`, `tmx_exchange`, `track_author`, `tas_time`, `author` and `latest_replay_date`. Exchanges seen: `tmnf`, `tmuf`, `tm2020`. Filtering on `track_author == "Nadeo"` gives 547 tracks.
- `GET /api/replays?tmx_id=` / `track_id=`, `GET /api/leaderboardCategories?track_id=`, `GET /api/replay?id=` (download) and `GET /api/replayData?id=&inputs=true` also exist.
- Track pages: `https://tmtas.exchange/trackshow/{track_id}?exchange={exchange}`.

**Matching.** Sheet TMX link → (exchange, TMX id) → TMTAS `tmx_id`. This links **520** rows exactly (all 65 TMNF maps, 231 TMUF, 122 Remakes, 87 TMO, 15 TMS). ESWC (old Nations exchange) and TM2 (ManiaExchange) have no TMTAS counterpart.

**What it adds.** A link to every matched map's TMTAS page. It also flags real uploads that are faster than the sheet: currently 4, for example TMNF A05 at 15.49 by Kristiano against 15.57 in the sheet. TMTAS times differ from the sheet by ±10 ms on some TMNF runs because of how they are stored, so only gaps over 10 ms are flagged. TMTAS is less complete than the sheet (59 maps where its best is slower), so the sheet stays the authority. TMTAS uploader names (`charliethepig`, `BoredCapturer`) are account names that don't map reliably to sheet names, so they are shown as they are and never merged into player profiles.

## 4. Proposed features

Every feature below is backed by the data above:
- **Home**: completion, time saved, latest records, per-game progress, the community's own milestone timeline and resource links.
- **Records**: every map in one searchable table, filtered by game, category, group and status, sorted by date, time saved or % saved.
- **Map page**: TAS against RTA, with links (video, replay, inputs, 3D viewer, TMX, TMTAS), the TMNF category bests and the record progression.
- **Games**: a page per game with completion per group.
- **Players**: a leaderboard and a profile per player, with their records, games and frequent collaborators.
- **Stats**: records per year, completion by game, the biggest savings and the most active pairs.
- **Search** across maps and players from every page.

## 5. Proposed architecture

```
Google Sheet ─┐  scripts/sync.py   ┌─► data/raw/sheet/*.csv + links.json ─┐ scripts/build.py ┌─► data/site.json ─► static site
TMTAS API ────┘  (GitHub Actions)  └─► data/raw/tmtas.json ───────────────┘ (pure, tested)   │    (GitHub Pages, no build step)
```

- **Raw** (`data/raw/`): exactly what the sources return, committed so every change is reviewable in git.
- **Transform** (`scripts/build.py`, stdlib Python): raw → `data/site.json`, with tests that check the totals against `Main`.
- **Config** (`data/config.json`): sheet id, tab ids, games, counting rules.
- **UI** (`index.html`, `css/`, `js/`): vanilla ES modules and a hash router. No framework, no bundler and no runtime dependencies, so it is static-host friendly.
- **Updates**: `.github/workflows/update.yml` syncs every 6 hours and on demand, builds, tests, and commits only when something changed.
- **Caching**: one JSON file, fetched once per visit and cached by the browser and CDN. Everything after that runs in memory.

## 6. Problems and solutions

| Problem | Solution |
|---|---|
| Links are only in cell hyperlinks | Read the XLSX export with openpyxl. `Demo/Beta` is matched by slug because XLSX sheet titles can't contain `/`. |
| Inconsistent layout between tabs | Find columns from the header row, and end a section at the first blank row. |
| No player ids, inconsistent spellings | Merge names only when they differ by case or spacing, and list the other spellings on the profile. |
| Maps have no ids | Use `game/slug(name)` for URLs and TMX ids for cross-source matching. |
| Score-based stunt maps | Detect integer values, show them as points and leave them out of time totals. |
| The sheet layout may change | `build.py` fails loudly if expected headers are missing, and tests pin the known totals. The previous `site.json` stays live until a build passes. |
| TMTAS and sheet disagree | The sheet is the authority. TMTAS is shown as a separate, labelled source. |
| The sandbox can't reach Google or TMTAS | The sync runs on GitHub Actions, which also makes it the production update path. |
