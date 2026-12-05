"""Keeps a copy of every replay and input file the sheet links to, in files/, so visitors download them
from this site instead of Google Drive, TMX or Pastebin.

A file is fetched once, the first time its link appears (i.e. when a new TAS or RTA run is added);
after that it is never requested again. Links that can't be fetched (Discord messages, private files)
are remembered in data/raw/mirror.json and retried only after a week; dead links (404) are never requested again.

Run after scripts/sync.py:  python3 scripts/mirror.py
"""
import hashlib
import io
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402

ROOT = build.ROOT
FILES = ROOT / "files"
STATE = ROOT / "data" / "raw" / "mirror.json"
UA = "NadeoTAS-site/1.0 (github.com/Kristiano55/NadeoTAS-Test)"
MAX_BYTES = 8 * 1024 * 1024
PER_RUN = 800  # downloads per run (~10 min); the backlog drains in a few runs, after that only new TASes
RETRY_AFTER = 7 * 86400


def source(url, kind):
    """Direct-download URL for a link, or None when it can't be fetched anonymously."""
    p = urllib.parse.urlparse(url)
    host = p.netloc.lower().removeprefix("www.")
    if host == "drive.google.com":
        m = re.search(r"/file/d/([\w-]+)", p.path) or re.search(r"[?&]id=([\w-]+)", url)
        return m and f"https://drive.usercontent.google.com/download?id={m.group(1)}&export=download&confirm=t"
    if host == "pastebin.com" and kind == "inputs":
        key = p.path.strip("/").split("/")[-1]
        return key and f"https://pastebin.com/raw/{key}"
    if host.endswith(("tm-exchange.com", "tmnf.exchange", "tmuf.exchange")) and "recordgbx" in p.path:
        return url  # TMX replay download
    if host == "tm.mania-exchange.com" and "/replays/download/" in p.path:
        return url
    return None  # Discord, YouTube and anything else: link only


def local_path(url, kind):
    h = hashlib.sha1(url.encode()).hexdigest()[:16]
    return f"files/{'replays' if kind == 'replay' else 'inputs'}/{h}.{'gbx' if kind == 'replay' else 'txt'}"


def wanted(records):
    """(url, kind) for every replay and inputs link on current records and the TMNF history."""
    out = {}
    for r in records:
        entries = [e for e in (r["tas"], r["rta"]) if e] + r.get("history", [])
        for e in entries:
            for kind in ("replay", "inputs"):
                u = e["links"].get(kind)
                if u:
                    out[u] = kind
    return out


def unzip_replay(data):
    """A replay shared as a .zip: the one .Gbx inside it (the 3D viewer and the game need the bare file)."""
    if data[:2] != b"PK":
        return data
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        gbx = [n for n in z.namelist() if n.lower().endswith(".gbx") and z.getinfo(n).file_size <= MAX_BYTES]
        if len(gbx) != 1:
            raise ValueError(f"zip with {len(gbx)} .gbx files")
        return z.read(gbx[0])


def why_invalid(data):
    if data.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
        return "an HTML page, not the file (private, or a Drive warning page)"
    return f"not a replay/inputs file (starts {data[:4]!r})"


def looks_valid(data, kind):
    if not data or data.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
        return False  # an HTML page (login, error, virus-scan notice) instead of the file
    return data[:3] == b"GBX" if kind == "replay" else True


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("file too large")
    return data


def main():
    site = build.build()
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    now = int(time.time())
    todo = []
    for url, kind in wanted(site["records"]).items():
        st = state.get(url, {})
        if st.get("path") and (ROOT / st["path"]).exists():
            continue
        if "404" in st.get("why", ""):
            continue  # dead link: never back; a replacement is a new URL in the sheet and gets fetched as new
        if st.get("failed") and now - st["failed"] < RETRY_AFTER and st.get("why") != "not a replay/inputs file":
            # (that old, vague reason is retried once to find out what the file is; zips are now unpacked)
            continue
        src = source(url, kind)
        if not src:
            if not st.get("skip"):
                state[url] = {"skip": True}  # not downloadable: remember, never request
            continue
        todo.append((url, kind, src))

    done = failed = 0
    for url, kind, src in todo[:PER_RUN]:
        try:
            data = fetch(src)
            if kind == "replay":
                data = unzip_replay(data)
            if not looks_valid(data, kind):
                raise ValueError(why_invalid(data))
            path = local_path(url, kind)
            (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
            (ROOT / path).write_bytes(data)
            state[url] = {"path": path, "bytes": len(data)}
            done += 1
        except Exception as e:  # keep going: one bad link must not stop the rest
            state[url] = {"failed": now, "why": str(e)[:80]}
            failed += 1
        time.sleep(0.7)  # be gentle with Drive, TMX and Pastebin

    STATE.write_text(json.dumps(state, indent=0, sort_keys=True), encoding="utf-8")
    stored = sum(1 for v in state.values() if v.get("path"))
    print(f"mirror: {done} downloaded, {failed} failed, {max(0, len(todo) - PER_RUN)} left for later runs, {stored} stored")


if __name__ == "__main__":
    main()
