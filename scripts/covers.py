"""One picture per game for the game tiles: the screenshot of one of its tracks on TMX (the page's og:image).

Fetched once per game and kept in img/games/; later runs make no requests. To change a game's picture,
set "cover" in data/config.json to a map name of that game and delete its line in data/raw/covers.json.

Run after scripts/sync.py:  python3 scripts/covers.py
"""
import io
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
from mirror import fetch  # noqa: E402

ROOT = build.ROOT
STATE = ROOT / "data" / "raw" / "covers.json"
TRIES = 6  # tracks tried per game; many old tracks have no screenshot


def og_image(html):
    m = re.search(rb'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', html) or \
        re.search(rb'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image', html)
    return m and m.group(1).decode()


def is_image(data):
    return data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n" or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")


def to_jpeg(data, out):
    """Square-ish 640px JPEG, so a tile never downloads a full-size screenshot."""
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert("RGB")
    im.thumbnail((960, 960))
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, "JPEG", quality=78, optimize=True, progressive=True)


def main():
    site = build.build()
    cfg = json.loads((ROOT / "data" / "config.json").read_text())
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    for g in cfg["games"]:
        path = f"img/games/{g['id']}.jpg"
        if state.get(g["id"], {}).get("path") and (ROOT / path).exists():
            continue
        recs = [r for r in site["records"] if r["game"] == g["id"] and r.get("tmx")]
        recs.sort(key=lambda r: r["name"] != g.get("cover"))  # the configured map first
        for r in recs[:TRIES]:
            try:
                img = og_image(fetch(r["tmx"]))
                data = img and fetch(img)
                if not data or not is_image(data) or len(data) < 5000:  # tiny = placeholder
                    raise ValueError("no screenshot")
                to_jpeg(data, ROOT / path)
                state[g["id"]] = {"path": path, "map": r["name"], "page": r["tmx"]}
                print(f"covers: {g['id']} from {r['name']}")
                break
            except Exception as e:  # try the next track
                print(f"covers: {g['id']} {r['name']}: {str(e)[:60]}")
            finally:
                time.sleep(0.7)
    STATE.write_text(json.dumps(state, indent=1, sort_keys=True), encoding="utf-8")


if __name__ == "__main__":
    main()
