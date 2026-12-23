"""Turns data/raw/ (sheet CSVs, sheet links, TMTAS tracks) into data/site.json (loaded on every visit) and
data/games/<game>.json (download links and category times, loaded when needed).

Run: python3 scripts/build.py   (stdlib only)
"""
import csv
import io
import json
import os
import re
import sys
import time
import urllib.parse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"

TIME_RE = re.compile(r"^(-)?(?:(\d+):)?(\d+)\.(\d{2,3})$")
CATEGORY = {"Nadeo Map": "Standard", "TMX Remix Map": "Standard"}
ENV_RE = re.compile(r"^(?:TMU |Star|Demo)?(Stadium|Island|Desert|Rally|Bay|Coast|Snow|Canyon|Valley|Lagoon)", re.I)
STADIUM_ONLY = {"tmnf", "eswc", "remakes"}
TAS_LINKS = ("video", "replay", "inputs", "viewer")  # the four icon columns after "Links"
RTA_LINKS = ("video", "replay")
TMX_HOSTS = {"tmnforever.tm-exchange.com": "tmnf", "tmnf.exchange": "tmnf",
             "united.tm-exchange.com": "tmuf", "tmuf.exchange": "tmuf"}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def parse_value(s):
    """'1:22.55' -> ('time', 82550); '607' and '1,171' -> ('score', 607 / 1171); anything else -> None."""
    s = (s or "").strip()
    if re.fullmatch(r"\d+|\d{1,3}(,\d{3})+", s):
        return ("score", int(s.replace(",", "")))
    m = TIME_RE.match(s)
    if not m:
        return None
    neg, mins, secs, frac = m.groups()
    ms = (int(mins or 0) * 60 + int(secs)) * 1000 + int(frac.ljust(3, "0"))
    return ("time", -ms if neg else ms)


def parse_date(s):
    for fmt in ("%d-%b-%y", "%d-%b-%Y"):  # 29-Nov-26, or typed out as 29-Nov-2026
        try:
            return datetime.strptime((s or "").strip(), fmt).date().isoformat()
        except ValueError:
            pass
    return None


def unreadable(what, s, parse):
    """A message for the Checks page when a cell holds something with digits that `parse` can't read, else None."""
    return f"{what} can’t be read: “{s}”" if re.search(r"\d", s) and not parse(s) else None


def split_authors(s):
    return [a.strip() for a in (s or "").split(" + ") if a.strip() and a.strip() != "-"]


def clean_url(u):
    u = (u or "").strip()
    if "google.com/url?" in u:  # unwrap Google redirect links
        u = urllib.parse.parse_qs(urllib.parse.urlparse(u).query).get("q", [u])[0]
    return u if u.startswith(("http://", "https://")) else None


def col(i):
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def read_csv(tab):
    return list(csv.reader(io.StringIO((RAW / "sheet" / f"{slug(tab)}.csv").read_text(encoding="utf-8"))))


def row_keys(rows):
    """A name for each row that survives rows being added above it: its first filled cell, numbered when it repeats."""
    seen, keys = Counter(), []
    for row in rows:
        first = next((c.strip() for c in row if c.strip()), "")
        seen[first] += 1
        keys.append(f"{first}#{seen[first]}")
    return keys


def links_by_row(rows, links):
    """{"C103": url} -> {"StadiumA1#1!C": url}, so inserting a row in the sheet only changes that row in links.json."""
    keys, out = row_keys(rows), {}
    for coord, url in links.items():
        c, r = re.fullmatch(r"([A-Z]+)(\d+)", coord).groups()
        out[f"{keys[int(r) - 1]}!{c}" if int(r) <= len(keys) else coord] = url  # a row past the CSV keeps its address
    return out


def links_by_cell(rows, links):
    """The inverse of links_by_row, read against the same CSV."""
    index, out = {k: i for i, k in enumerate(row_keys(rows))}, {}
    for key, url in links.items():
        rk, _, c = key.rpartition("!")
        out[f"{c}{index[rk] + 1}" if rk in index else key] = url
    return out


def cell(rows, r, c):
    return rows[r][c].strip() if r < len(rows) and c < len(rows[r]) else ""


def link_at(links, r, c):
    return clean_url(links.get(f"{col(c)}{r + 1}"))


def links_from(links, r, start, names):
    out = {n: link_at(links, r, start + i) for i, n in enumerate(names)}
    return {k: v for k, v in out.items() if v}


def tmx_ref(url):
    """TMX track URL -> (exchange, id) when it is an exchange TMTAS also covers."""
    if not url:
        return None
    p = urllib.parse.urlparse(url)
    ex = TMX_HOSTS.get(p.netloc.lower())
    m = re.search(r"/trackshow/(\d+)", p.path)
    return (ex, int(m.group(1))) if ex and m else None


def parse_game(game, rows, links, first_group="Campaign"):
    """Each game tab is a stack of sections: an optional 'Label:' row, then a header row holding
    'TAS Record' and 'RTA Record', then one row per map until a blank row."""
    out, groups = [], {}
    label, desc = None, ""
    i = 0
    while i < len(rows):
        row = [c.strip() for c in rows[i]]
        if "TAS Record" not in row:
            first = next((j for j, c in enumerate(row[:3]) if c), None)  # side tables start further right
            # short rows ('Pro Tracks:', 'TMX 22nd Anniversary') name a group; long ones are notes
            if first is not None and len(row[first]) <= 40:
                label = row[first].rstrip(":").strip()
                desc = next((c for c in row[first + 1:first + 3] if c and c not in ("TMX Pack", "TMX List", "Google Drive")), "")
            i += 1
            continue
        t = row.index("TAS Record")
        r = next((j for j, c in enumerate(row) if c.startswith("RTA Record")), None)
        title = next(c for c in row if c)
        alt = bool(label and label.lower().startswith("noteworthy alternate"))
        group = "Alternate runs" if alt else (label or first_group)
        if desc and not alt:
            groups.setdefault(group, desc)
        i += 1
        while i < len(rows):
            name = cell(rows, i, t - 1)
            if not name or name.endswith(":") or "TAS Record" in rows[i]:
                break
            tas_v, rta_v = parse_value(cell(rows, i, t)), parse_value(cell(rows, i, r)) if r else None
            env = "Stadium" if game in STADIUM_ONLY else (ENV_RE.match(name).group(1).title() if ENV_RE.match(name) else None)
            rec = {
                "game": game, "group": group, "cat": CATEGORY.get(title, title), "name": name, "alt": alt,
                "env": env, "kind": (tas_v or rta_v or ("time",))[0],
                "tmx": link_at(links, i, t - 1),
                "tas": None, "rta": None,
            }
            if tas_v:
                rec["tas"] = {"v": tas_v[1], "by": split_authors(cell(rows, i, t + 2)),
                              "date": parse_date(cell(rows, i, t + 3)), "links": links_from(links, i, t + 4, TAS_LINKS),
                              "sheetDiff": (parse_value(cell(rows, i, t + 1)) or (None, None))[1]}
            if rta_v:
                rec["rta"] = {"v": rta_v[1], "by": cell(rows, i, r + 1),
                              "date": parse_date(cell(rows, i, r + 2)), "links": links_from(links, i, r + 3, RTA_LINKS)}
            rec["unreadable"] = [m for m in (
                unreadable("TAS time", cell(rows, i, t), parse_value),
                unreadable("TAS date", cell(rows, i, t + 3), parse_date),
                r and unreadable("RTA time", cell(rows, i, r), parse_value),
                r and unreadable("RTA date", cell(rows, i, r + 2), parse_date)) if m]
            out.append(rec)
            i += 1
        label, desc = None, ""
        first_group = "Campaign"
    return out, groups


def parse_tmnf_history(rows, links):
    """'TMNF Hist.': one 9-column block per map (Category | Record | Author(s) | Date | 4 links),
    newest first, plus a summary table of the best time per category (columns B-H)."""
    hist = {}
    for c, head in enumerate(rows[1]):
        m = re.match(r"^([A-E]\d\d)-", head.strip())
        if not m:
            continue
        entries, r = [], 3
        while cell(rows, r, c + 1):
            v = parse_value(cell(rows, r, c + 1))
            if v:
                entries.append({"cat": cell(rows, r, c), "v": v[1], "by": split_authors(cell(rows, r, c + 2)),
                                "date": parse_date(cell(rows, r, c + 3)), "links": links_from(links, r, c + 4, TAS_LINKS)})
            r += 1
        hist[m.group(1)] = entries
    cats, defs = {}, {}
    head = next(r for r in range(len(rows)) if cell(rows, r, 1) == "Nadeo Map")
    names = [cell(rows, head, c) for c in range(2, 8)]
    for r in range(2, head):
        if cell(rows, r, 1) and cell(rows, r, 2):
            defs[cell(rows, r, 1)] = cell(rows, r, 2)
    for r in range(head + 1, len(rows)):
        m = cell(rows, r, 1)
        if not re.fullmatch(r"[A-E]\d\d", m):
            continue
        cats[m] = {n: (parse_value(cell(rows, r, 2 + k)) or (None, None))[1] for k, n in enumerate(names)}
    return hist, cats, defs


def parse_main(rows, links):
    """Main tab: community resource links and the milestone timeline."""
    resources, milestones, maintainers = [], [], []
    for r in range(len(rows)):
        label, value = cell(rows, r, 1), cell(rows, r, 3)
        url = link_at(links, r, 3)
        if label.startswith("Spreadsheet maintained by"):
            maintainers = [m.strip() for m in value.split("|") if m.strip()]
        elif value.startswith("Date:") or value == "???":
            d = value.replace("Date:", "").strip()
            iso = None
            try:
                iso = datetime.strptime(d, "%d %B %Y").date().isoformat()
            except ValueError:
                pass
            milestones.append({"label": label, "date": iso, "url": url})
        elif label and url:
            resources.append({"label": label, "text": value, "url": url})
    return resources, milestones, maintainers


def attach_ids(records):
    seen = Counter()
    for rec in records:
        base = f"{rec['game']}/{slug(rec['name'])}" + ("" if rec["cat"] == "Standard" or slug(rec["cat"]) in slug(rec["name"]) else f"-{slug(rec['cat'])}")
        seen[base] += 1
        rec["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"


def saved(rec):
    """RTA minus TAS in ms (time maps only); can be negative when the TAS is slower."""
    if rec["kind"] != "time" or not rec["tas"] or not rec["rta"]:
        return None
    return rec["rta"]["v"] - rec["tas"]["v"]


SAME_PLAYER = {}  # alias key -> key of the name it is credited as, from data/overrides.json


def player_key(name):
    k = name.strip().lower()
    return SAME_PLAYER.get(k, k)


def is_standard(rec):
    return rec["cat"] == "Standard" and not rec["alt"]


def build_players(records, include=is_standard):
    """Credit for every included record: 1 TAS each, contribution 1/N, RTA-minus-TAS split N ways
    (the Main tab's method, except that spellings differing only in case or spaces are merged)."""
    spellings = defaultdict(Counter)
    stats = {}
    for rec in records:
        if not include(rec) or not rec["tas"]:
            continue
        by = rec["tas"]["by"]
        for name in by:
            k = player_key(name)
            spellings[k][name] += 1
            p = stats.setdefault(k, {"tases": 0, "contrib": 0.0, "saved": 0, "records": [], "games": Counter(), "partners": Counter()})
            p["tases"] += 1
            p["contrib"] += 1 / len(by)
            s = saved(rec)
            if s is not None:
                p["saved"] += s / len(by)
            p["records"].append(rec["id"])
            p["games"][rec["game"]] += 1
            for other in by:
                if player_key(other) != k:
                    p["partners"][player_key(other)] += 1
    display = {k: c.most_common(1)[0][0] for k, c in spellings.items()}
    used_slugs = Counter()
    players = []
    for k, p in stats.items():
        s = slug(display[k]) or "player"
        used_slugs[s] += 1
        players.append({
            "id": s if used_slugs[s] == 1 else f"{s}-{used_slugs[s]}", "key": k, "name": display[k],
            "aka": sorted(n for n in spellings[k] if n != display[k]),
            "tases": p["tases"], "contrib": round(p["contrib"], 2), "saved": round(p["saved"]),
            "records": p["records"], "games": dict(p["games"]),
            "partners": [[display[o], n] for o, n in p["partners"].most_common(8)],
        })
    players.sort(key=lambda p: (-p["contrib"], -p["tases"], p["name"].lower()))
    return players


def match_tmtas(records, tracks):
    by_tmx = {(t["tmx_exchange"], t["tmx_id"]): t for t in tracks}
    for rec in records:
        ref = tmx_ref(rec["tmx"])
        t = by_tmx.get(ref) if ref else None
        if not t:
            continue
        rec["tmtas"] = {
            "url": f"https://tmtas.exchange/trackshow/{t['track_id']}?exchange={t['tmx_exchange']}",
            "v": t.get("tas_time"), "by": t.get("author") or "",
            "date": datetime.fromtimestamp(t["latest_replay_date"], timezone.utc).date().isoformat() if t.get("latest_replay_date") else None,
        }


def attach_mirror(records):
    """Point replay/inputs links at the copies scripts/mirror.py stored in files/, where there is one."""
    f = RAW / "mirror.json"
    mirror = json.loads(f.read_text()) if f.exists() else {}
    for rec in records:
        for e in [e for e in (rec["tas"], rec["rta"]) if e] + rec.get("history", []):
            for kind in ("replay", "inputs"):
                m = mirror.get(e["links"].get(kind))
                if m and m.get("path") and (ROOT / m["path"]).exists():
                    e["links"][kind + "File"] = m["path"]
                elif m and "404" in m.get("why", ""):
                    e["links"][kind + "Dead"] = True  # the host says the file is gone


HISTORY = RAW / "history.json"


def attach_logged_history(records):
    """Maps without a history in the sheet get the runs this site saw being beaten (see log_beaten),
    followed by the current TAS, in the same shape as the sheet's TMNF history. A logged run that isn't slower than the
    current TAS is left out: the faster run that beat it was taken out of the sheet again."""
    logged = json.loads(HISTORY.read_text()) if HISTORY.exists() else []
    by_id = {}
    for h in logged:
        by_id.setdefault(h["id"], []).append({k: v for k, v in h.items() if k != "id"})
    for rec in records:
        if rec.get("history") or not rec["tas"]:
            continue
        beaten = [h for h in by_id.get(rec["id"], []) if h["v"] > rec["tas"]["v"]]
        if not beaten:
            continue
        cur = {"cat": rec["cat"], "v": rec["tas"]["v"], "by": rec["tas"]["by"], "date": rec["tas"]["date"], "links": rec["tas"]["links"]}
        rec["history"] = sorted(beaten + [cur], key=lambda h: h["v"])
        rec["logged"] = True


def log_beaten(old_records, records, today):
    """Compares the last published records with the new ones; a TAS replaced by a faster one is saved to
    data/raw/history.json, so every map builds up a history from now on. Returns how many were added."""
    logged = json.loads(HISTORY.read_text()) if HISTORY.exists() else []
    seen = {(h["id"], h["v"], h["date"]) for h in logged}
    old = {r["id"]: r for r in old_records}
    added = 0
    for rec in records:
        o = old.get(rec["id"])
        if not (o and o.get("tas") and rec["tas"] and rec["kind"] == "time" and rec["tas"]["v"] < o["tas"]["v"]):
            continue
        t = o["tas"]
        if (rec["id"], t["v"], t.get("date")) in seen:
            continue
        links = {k: v for k, v in t.get("links", {}).items() if not k.endswith(("File", "Dead"))}
        logged.append({"id": rec["id"], "cat": rec["cat"], "v": t["v"], "by": t["by"], "date": t.get("date"), "links": links, "beatenOn": today})
        added += 1
    if added:
        HISTORY.write_text(json.dumps(logged, indent=0, ensure_ascii=False), encoding="utf-8")
    return added


def data_checks(records, off):
    """Likely sheet mistakes, listed on the site's Checks page so maintainers can fix them."""
    today = time.strftime("%Y-%m-%d")
    out = []
    for r in records:
        bad = r.pop("unreadable")
        out += [{"id": r["id"], "issue": m} for m in bad]
        t = r["tas"]
        if not t:
            continue
        if r["saved"] is not None and r["saved"] < 0:
            out.append({"id": r["id"], "issue": "TAS is slower than RTA"})
        if not r["rta"] and r["kind"] == "time":
            out.append({"id": r["id"], "issue": "No RTA time"})
        if not t["by"]:
            out.append({"id": r["id"], "issue": "No TASer named"})
        if not t["date"] and not any(m.startswith("TAS date") for m in bad):
            out.append({"id": r["id"], "issue": "No TAS date"})
        if t["date"] and t["date"] > today:
            out.append({"id": r["id"], "issue": "TAS date is in the future"})
        if r["id"] in off:
            out.append({"id": r["id"], "issue": "The sheet's “vs. RTA” value disagrees with RTA − TAS"})
    return out


def load_overrides():
    f = ROOT / "data" / "overrides.json"
    o = json.loads(f.read_text()) if f.exists() else {}
    return {k: o.get(k) or d for k, d in (("samePlayer", []), ("alt", {}), ("hide", []))}


def apply_overrides(records, o):
    """Hand fixes from data/overrides.json. Returns the records left, and raises on an id that matches no map,
    so a renamed map in the sheet can't silently turn an override off."""
    ids = {r["id"] for r in records}
    unknown = sorted((set(o["alt"]) | set(o["hide"])) - ids)
    if unknown:
        raise SystemExit(f"data/overrides.json names maps that are not in the sheet: {unknown}")
    SAME_PLAYER.clear()
    for names in o["samePlayer"]:
        SAME_PLAYER.update({n.strip().lower(): names[0].strip().lower() for n in names[1:]})
    for r in records:
        r["alt"] = o["alt"].get(r["id"], r["alt"])
    return [r for r in records if r["id"] not in o["hide"]]


def build():
    cfg = json.loads((ROOT / "data" / "config.json").read_text())
    links = json.loads((RAW / "sheet" / "links.json").read_text())
    links = {tab: links_by_cell(read_csv(tab), l) for tab, l in links.items()}
    records, groups = [], {}
    for g in cfg["games"]:
        recs, gr = parse_game(g["id"], read_csv(g["tab"]), links.get(g["tab"], {}), g.get("firstGroup", "Campaign"))
        if not recs:
            raise SystemExit(f"no records parsed from tab {g['tab']!r}: did its layout change?")
        records += recs
        groups[g["id"]] = gr
    attach_ids(records)
    overrides = load_overrides()
    records = apply_overrides(records, overrides)

    hist, cats, defs = parse_tmnf_history(read_csv("TMNF Hist."), links.get("TMNF Hist.", {}))
    for rec in records:
        if rec["game"] == "tmnf" and rec["cat"] == "Standard" and rec["name"] in hist:
            rec["history"] = hist[rec["name"]]
            rec["cats"] = cats.get(rec["name"])

    attach_logged_history(records)
    attach_mirror(records)
    tmtas_file = RAW / "tmtas.json"
    match_tmtas(records, json.loads(tmtas_file.read_text()) if tmtas_file.exists() else [])
    off = []
    for rec in records:
        rec["saved"] = saved(rec)
        d = rec["tas"].pop("sheetDiff") if rec["tas"] else None
        if d is not None and rec["saved"] is not None and abs(d + rec["saved"]) > 5:
            off.append(rec["id"])
    if off:
        print(f"warning: 'vs. RTA' disagrees with RTA - TAS on {len(off)} rows: {off[:10]}", file=sys.stderr)

    resources, milestones, maintainers = parse_main(read_csv("Main"), links.get("Main", {}))
    dates = [r["tas"]["date"] for r in records if r["tas"] and r["tas"]["date"]]
    covers_file = RAW / "covers.json"
    covers = json.loads(covers_file.read_text()) if covers_file.exists() else {}
    site = {
        "asOf": max(dates) if dates else None,
        "sheetUrl": f"https://docs.google.com/spreadsheets/d/{cfg['sheetId']}/edit",
        "games": [{k: g[k] for k in ("id", "short", "name")} | {"groups": groups[g["id"]]}
                  | ({"cover": covers[g["id"]]} if (ROOT / covers.get(g["id"], {}).get("path", "-")).exists() else {})
                  for g in cfg["games"]],
        "envIcons": {e: p for e, p in covers.get("env", {}).items() if (ROOT / p).exists()},
        "categoryDefs": defs,
        "resources": resources, "milestones": milestones, "maintainers": maintainers,
        "records": records,
        "checks": data_checks(records, set(off)),
        "overrides": overrides,
        "players": build_players(records),  # standard categories only (the site's default view)
        "playersAll": build_players(records, lambda r: True),  # with alt categories and alternate runs
    }
    return site


def compact(site):
    """What the browser downloads: records without null/false fields (the site treats missing the same) and
    players without their record-id lists (the site finds a player's runs from the records)."""
    drop = lambda d: {k: v for k, v in d.items() if v is not None and v is not False}
    out = dict(site)
    out["records"] = [drop(r) | {k: drop(r[k]) for k in ("tas", "rta") if r.get(k)} for r in site["records"]]
    for key in ("players", "playersAll"):
        out[key] = [{k: v for k, v in p.items() if k != "records"} for p in site[key]]
    return out


def split(site):
    """site.json keeps what every page needs; each game's links (except TAS videos), TMX and TMTAS details,
    TMNF category times and history links go to data/games/<game>.json, which the site fetches only when a map page or the
    checks page needs them. Returns (core, {game: details})."""
    core = compact(site)
    vid = lambda links: {"video": links["video"]} if links.get("video") else {}
    details, records = {}, []
    for r in core["records"]:
        r, d = dict(r), {}
        for k in ("tas", "rta"):
            if r.get(k):
                keep = vid(r[k]["links"]) if k == "tas" else {}  # the TASes page filters on "has a video"
                if r[k]["links"] != keep:
                    d[k] = {x: v for x, v in r[k]["links"].items() if x not in keep}
                r[k] = r[k] | {"links": keep}
        if r.get("history"):
            d["history"] = [h["links"] for h in r["history"]]
            r["history"] = [h | {"links": {}} for h in r["history"]]
        for k in ("cats", "tmx"):
            if k in r:
                d[k] = r.pop(k)
        if r.get("tmtas"):
            d["tmtas"], r["tmtas"] = r["tmtas"], {"v": r["tmtas"]["v"]}  # the time is enough for the TMTAS flag
        if d:
            details.setdefault(r["game"], {})[r["id"]] = d
        records.append(r)
    return core | {"records": records}, details


def published_records():
    """The records as last written by split(), with their links merged back (for log_beaten)."""
    core = json.loads((ROOT / "data" / "site.json").read_text())
    details = {}
    for f in (ROOT / "data" / "games").glob("*.json"):
        details |= json.loads(f.read_text())
    for r in core["records"]:
        d = details.get(r["id"], {})
        for k in ("tas", "rta"):
            if r.get(k):
                r[k]["links"] = r[k].get("links", {}) | d.get(k, {})  # log_beaten only reads tas
    return core["records"]


def shrink_problems(old, new):
    """Big drops in what would be published; they usually mean a tab was cleared or re-sorted by accident."""
    o, n = sum(1 for r in old if r.get("tas")), sum(1 for r in new if r.get("tas"))
    out = [f"TASes would drop from {o} to {n}"] if n < o * 0.95 else []
    og, ng = Counter(r["game"] for r in old), Counter(r["game"] for r in new)
    return out + [f"{g} would drop from {c} to {ng[g]} maps" for g, c in og.items() if ng[g] < c * 0.75]


if __name__ == "__main__":
    out = ROOT / "data" / "site.json"
    site = build()
    old = published_records() if out.exists() else None
    problems = shrink_problems(old, site["records"]) if old and not os.environ.get("ALLOW_SHRINK") else []
    if problems:
        sys.exit("Not published, the sheet looks damaged: " + "; ".join(problems)
                 + ". If this is intended, run the update by hand with 'allow shrink' ticked.")
    if old and log_beaten(old, site["records"], time.strftime("%Y-%m-%d")):
        site = build()  # again, so the newly beaten runs are in the history
    core, details = split(site)
    out.write_text(json.dumps(core, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "data" / "games").mkdir(exist_ok=True)
    for g in site["games"]:
        (ROOT / "data" / "games" / f"{g['id']}.json").write_text(
            json.dumps(details.get(g["id"], {}), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = len(site["records"])
    done = sum(1 for r in site["records"] if r["tas"] and not r["alt"])
    print(f"site.json: {n} records ({done} with a TAS), {len(site['players'])} players, as of {site['asOf']}", file=sys.stderr)
