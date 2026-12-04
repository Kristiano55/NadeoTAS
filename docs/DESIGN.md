# Design and site plan

## Direction
A professional, dark sea theme: deep navy background, cool grey text, hairline rules and tabular numbers carry the page. A single sea-teal accent marks interaction, records and progress. There are no cards, gradients or glow, and the only mark is a small two-wave glyph next to the wordmark.

## Tokens (`css/site.css`)
| Token | Value | Use |
|---|---|---|
| `--bg` / `--bg-2` / `--field` | `#0a1620` / `#0f202d` / `#0d1c27` | page / bands / inputs |
| `--ink` / `--ink-2` / `--ink-3` | `#e4ecf1` / `#a8b9c6` / `#8095a5` | text levels (contrast 15.3 / 9.1 / 5.9 on `--bg`) |
| `--line` / `--line-strong` | `#1c3242` / `#2b4a5e` | hairlines / section rules |
| `--sea` / `--sea-wash` | `#2a8f9a` / teal at 7% | bar fills, selection / row hover |
| `--accent` / `--accent-2` | `#5cd0d6` / `#9fd8c9` | links, active nav, record values / one secondary figure |

Type: **IBM Plex Sans** (headings 600, UI and body) and **IBM Plex Mono** (times and numbers). The scale goes 13 / 15 / 16 / 20 / 28 / clamp(28→48) px, with 4 px spacing steps (4, 8, 12, 16, 24, 32, 48, 72). Corners are square and there are no shadows.

## Components
Masthead and nav · section heading · figure row (numbers split by vertical rules) · data table (sortable headers, sticky on desktop, collapses to two-line rows on mobile) · filter bar (native selects and a search field) · progress rule (3 px) · link set (text links: Video, Replay, Inputs, 3D, TMX, TMTAS) · SVG charts (bars, progression step line) · empty, loading and error states.

## Sitemap
| Route | Purpose | Data |
|---|---|---|
| `#/` | Overview: completion, time saved, latest records, games, milestones, resources | records, games, milestones, resources |
| `#/records?game&cat&group&status&q&sort` | Find any map; every filter lives in the URL | records |
| `#/map/<game>/<slug>` | One map: TAS vs RTA, links, category bests, progression, TMTAS | record, history, tmtas |
| `#/games`, `#/game/<id>` | Completion per game and group, with the game's maps | records, groups |
| `#/players`, `#/player/<id>` | Leaderboard, then one TASer's TASes, games and partners | players, records |
| `#/stats` | Records per year, completion by game, biggest savings, top pairs | records, players |
| `#/search?q` | Maps and TASers matching a query | records, players |
| `#/about` | Sources, counting method, credits, last update | config, milestones |

Navigation: masthead nav (TASes · Games · TASers · Stats · About), a search box on every page, and every map and player name links to its page. Map pages link back to their game and group, and player pages link to their maps.
