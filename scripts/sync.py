"""Downloads the source data into data/raw/ (no credentials needed).

  - Google Sheet: the .xlsx export (hyperlinks); the used tabs as CSV (displayed values) only when the sheet changed
  - TMTAS Exchange: Nadeo-authored tracks, re-read only when new replays were uploaded (see sync_tmtas)

Run: python3 scripts/sync.py   (needs openpyxl)
"""
import csv, hashlib, io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

import openpyxl

from build import links_by_row

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
UA = "NadeoTAS-site/1.0 (github.com/Kristiano55/NadeoTAS)"
CFG = json.loads((ROOT / "data" / "config.json").read_text())


def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
                return r.read()
        except Exception as e:  # network hiccup or 5xx: back off and retry
            if i == tries - 1:
                raise
            print(f"retry {url}: {e}", file=sys.stderr)
            time.sleep(5 * (i + 1))


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def sync_sheet():
    """One .xlsx download per run. The 11 per-tab CSVs (displayed values, which build.py reads) are only
    downloaded again when a cell value or link in the xlsx differs from last run."""
    base = f"https://docs.google.com/spreadsheets/d/{CFG['sheetId']}/export"
    out = RAW / "sheet"
    out.mkdir(parents=True, exist_ok=True)
    data = get(f"{base}?format=xlsx")
    if data.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
        sys.exit("sheet is not link-viewable (got an HTML page instead of a spreadsheet)")
    # Hyperlinks only survive in the .xlsx export. Cell links, or =HYPERLINK("url", ...) formulas.
    wb = openpyxl.load_workbook(io.BytesIO(data))
    values = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    links, digest = {}, hashlib.sha1()
    loose = lambda n: re.sub(r"[^a-z0-9]", "", n.lower())  # xlsx drops "/" from titles: "Demo/Beta" -> "DemoBeta"
    by_title = {loose(n): n for n in CFG["tabs"]}
    for ws in wb.worksheets:
        name = by_title.get(loose(ws.title))
        if not name:
            continue
        found = {}
        for row in ws.iter_rows():
            for c in row:
                url = c.hyperlink.target if c.hyperlink and c.hyperlink.target else None
                if not url and isinstance(c.value, str) and c.value.upper().startswith("=HYPERLINK"):
                    m = re.search(r'"(https?://[^"]+)"', c.value)
                    url = m and m.group(1)
                if url:
                    found[c.coordinate] = url
        links[name] = found
        digest.update(json.dumps([name, list(values[ws.title].iter_rows(values_only=True))], default=str).encode())
    missing = set(CFG["tabs"]) - set(links)
    print(f"links: {sum(map(len, links.values()))}" + (f" (no xlsx sheet for {sorted(missing)}; xlsx has {wb.sheetnames})" if missing else ""))

    digest.update(json.dumps(links, sort_keys=True).encode())
    stamp, fp = out / "fingerprint.txt", digest.hexdigest()
    have = all((out / f"{slug(n)}.csv").exists() for n in CFG["tabs"])
    if have and not missing and stamp.exists() and stamp.read_text().strip() == fp:
        print(f"sheet unchanged since last run: 1 request, {len(CFG['tabs'])} CSV downloads skipped")
    else:
        download_csvs(base, out)
        stamp.write_text(fp + "\n", encoding="utf-8")
    # keyed by row against the CSVs build.py will read, so an inserted row doesn't rewrite every link below it
    rows = {n: list(csv.reader(io.StringIO(p.read_text(encoding="utf-8")))) for n in links if (p := out / f"{slug(n)}.csv").exists()}
    keyed = {n: links_by_row(rows[n], l) if n in rows else l for n, l in links.items()}
    (out / "links.json").write_text(json.dumps(keyed, indent=0, sort_keys=True), encoding="utf-8")


def download_csvs(base, out):
    for name, gid in CFG["tabs"].items():
        text = get(f"{base}?format=csv&gid={gid}").decode("utf-8")
        if text.lstrip().lower().startswith(("<!doctype", "<html")):
            sys.exit("sheet is not link-viewable (got an HTML page instead of CSV)")
        rows = list(csv.reader(io.StringIO(text)))
        (out / f"{slug(name)}.csv").write_text(text, encoding="utf-8")
        print(f"sheet {name}: {len(rows)} rows")


def tmtas(path, **q):
    return json.loads(get(f"https://tmtas.exchange/api/{path}?{urllib.parse.urlencode(q)}"))


def nadeo(tracks):
    return [t for t in tracks if (t.get("track_author") or "").strip().lower() == "nadeo" and t.get("tmx_exchange") in CFG["tmtasExchanges"]]


def sync_tmtas():
    """Incremental: one /replays call per run lists uploads since the newest one we know of; only the
    tracks those uploads belong to are re-read. A full sweep of every track runs once a month as a safety net (it also
    catches uploads whose date was set in the past, which the date cursor can't see)."""
    state_file, tracks_file = RAW / "tmtas_state.json", RAW / "tmtas.json"
    state = json.loads(state_file.read_text()) if state_file.exists() else {"cursor": 0, "lastFull": 0}
    tracks = {t["track_id"]: t for t in json.loads(tracks_file.read_text())} if tracks_file.exists() else {}
    now, requests = int(time.time()), 0
    if not tracks or now - state["lastFull"] > 30 * 86400:
        tracks, start = {}, 0
        for ex in CFG["tmtasExchanges"]:
            start = 0
            while True:
                j = tmtas("tracks", exchange=ex, amount=50, fromResultIndex=start)
                requests += 1
                res = j.get("results") or []
                tracks.update({t["track_id"]: t for t in nadeo(res)})
                start += len(res)
                if not res or start >= (j.get("total") or 0):
                    break
                time.sleep(0.3)
        state["lastFull"] = now
        newest = tmtas("replays", minDate=now - 86400)  # set the cursor without re-reading tracks
        requests += 1
        state["cursor"] = max([r.get("date") or 0 for r in newest] + [now - 86400])
        print(f"tmtas: full sweep, {len(tracks)} Nadeo tracks")
    else:
        fresh = [r for r in tmtas("replays", minDate=state["cursor"] + 1) if (r.get("date") or 0) > state["cursor"]]
        requests += 1
        for tmx_id in sorted({r["tmx_id"] for r in fresh if r.get("tmx_id")}):
            tracks.update({t["track_id"]: t for t in nadeo(tmtas("tracks", tmx_id=tmx_id).get("results") or [])})
            requests += 1
        state["cursor"] = max([r.get("date") or 0 for r in fresh] + [state["cursor"]])
        print(f"tmtas: {len(fresh)} new uploads since last run")
    out = sorted(tracks.values(), key=lambda t: (t["tmx_exchange"], t["track_id"]))
    tracks_file.write_text(json.dumps(out, indent=0), encoding="utf-8")
    state_file.write_text(json.dumps(state), encoding="utf-8")
    print(f"tmtas: {len(out)} Nadeo tracks, {requests} requests this run")


if __name__ == "__main__":
    sync_sheet()
    sync_tmtas()
