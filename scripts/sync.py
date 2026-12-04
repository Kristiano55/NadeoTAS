"""Downloads the source data into data/raw/ (no credentials needed).

  - Google Sheet: every tab as CSV (displayed values) + all cell hyperlinks from the .xlsx export
  - TMTAS Exchange: every Nadeo-authored track on the configured exchanges

Run: python3 scripts/sync.py   (needs openpyxl)
"""
import csv, io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
UA = "NadeoTAS-site/1.0 (github.com/Kristiano55/NadeoTAS-Test)"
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
    base = f"https://docs.google.com/spreadsheets/d/{CFG['sheetId']}/export"
    out = RAW / "sheet"
    out.mkdir(parents=True, exist_ok=True)
    for name, gid in CFG["tabs"].items():
        text = get(f"{base}?format=csv&gid={gid}").decode("utf-8")
        if text.lstrip().lower().startswith(("<!doctype", "<html")):
            sys.exit("sheet is not link-viewable (got an HTML page instead of CSV)")
        rows = list(csv.reader(io.StringIO(text)))
        (out / f"{slug(name)}.csv").write_text(text, encoding="utf-8")
        print(f"sheet {name}: {len(rows)} rows")
    # Hyperlinks only survive in the .xlsx export. Cell links, or =HYPERLINK("url", ...) formulas.
    wb = openpyxl.load_workbook(io.BytesIO(get(f"{base}?format=xlsx")))
    links = {}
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
    (out / "links.json").write_text(json.dumps(links, indent=0, sort_keys=True), encoding="utf-8")
    missing = set(CFG["tabs"]) - set(links)
    print(f"links: {sum(map(len, links.values()))}" + (f" (no xlsx sheet for {sorted(missing)}; xlsx has {wb.sheetnames})" if missing else ""))


def sync_tmtas():
    tracks = []
    for ex in CFG["tmtasExchanges"]:
        start = 0
        while True:
            q = urllib.parse.urlencode({"exchange": ex, "amount": 50, "fromResultIndex": start})
            j = json.loads(get(f"https://tmtas.exchange/api/tracks?{q}"))
            res = j.get("results") or []
            tracks += [t for t in res if (t.get("track_author") or "").strip().lower() == "nadeo"]
            start += len(res)
            if not res or start >= (j.get("total") or 0):
                break
            time.sleep(0.3)
    tracks = sorted({t["track_id"]: t for t in tracks}.values(), key=lambda t: (t["tmx_exchange"], t["track_id"]))
    (RAW / "tmtas.json").write_text(json.dumps(tracks, indent=0), encoding="utf-8")
    print(f"tmtas: {len(tracks)} Nadeo tracks")


if __name__ == "__main__":
    sync_sheet()
    sync_tmtas()
