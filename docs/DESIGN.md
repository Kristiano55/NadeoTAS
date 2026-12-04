# Design and site plan

## Direction
An editorial record book, not a dashboard. Warm paper, charcoal ink, hairline rules and tabular numbers carry the page. Sakura pink is used sparingly: progress fills, the current row and the season mark in the masthead. A muted red (*beni*) marks interaction and records, and gold is used once, for the overall completion figure. Each section has one Japanese word next to its English heading (記録 records, 走者 runners, 統計 statistics), the way bilingual Japanese editorial sites label sections. They are labels, not decoration.

## Tokens (`css/site.css`)
| Token | Value | Use |
|---|---|---|
| `--paper` / `--paper-2` | `#f7f3ee` / `#efe8df` | page / bands, table header |
| `--ink` / `--ink-2` / `--ink-3` | `#221e1c` / `#5d5650` / `#8a817a` | text levels (all AA on paper) |
| `--line` | `#ddd3c8` | hairlines |
| `--sakura` / `--sakura-wash` | `#e9b3bc` / `#f7e6e7` | fills, selection, highlights |
| `--beni` | `#a3303b` | links, active nav, record marks |
| `--gold` | `#7a602f` | one accent figure |

Type: **Shippori Mincho** (headings, Japanese labels), **Zen Kaku Gothic New** (UI and body), **IBM Plex Mono** (times and numbers). All three cover Latin, and the first two cover Japanese. The scale goes 13 / 15 / 16 / 20 / 28 / clamp(34→52) px, with 4 px spacing steps (4, 8, 12, 16, 24, 32, 48, 72). Corners are square: no rounded cards and no shadows.

## Components
Masthead and nav · section heading (EN + 和) · figure row (numbers split by vertical rules) · data table (sortable headers, sticky on desktop, collapses to two-line rows on mobile) · filter bar (native selects and a search field) · progress rule (3 px) · link set (text links: Video, Replay, Inputs, 3D, TMX, TMTAS) · SVG charts (bars, progression step line) · empty, loading and error states.

## Sitemap
| Route | Purpose | Data |
|---|---|---|
| `#/` | Overview: completion, time saved, latest records, games, milestones, resources | records, games, milestones, resources |
| `#/records?game&cat&group&status&q&sort` | Find any map; every filter lives in the URL | records |
| `#/map/<game>/<slug>` | One map: TAS vs RTA, links, category bests, progression, TMTAS | record, history, tmtas |
| `#/games`, `#/game/<id>` | Completion per game and group, with the game's maps | records, groups |
| `#/players`, `#/player/<id>` | Leaderboard, then one runner's records, games and partners | players, records |
| `#/stats` | Records per year, completion by game, biggest savings, top pairs | records, players |
| `#/search?q` | Maps and runners matching a query | records, players |
| `#/about` | Sources, counting method, credits, last update | config, milestones |

Navigation: masthead nav (Records · Games · Runners · Stats · About), a search box on every page, and every map and player name links to its page. Map pages link back to their game and group, and player pages link to their maps.
