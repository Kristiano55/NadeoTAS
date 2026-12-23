"""python3 -m unittest discover -s tests   (stdlib only)"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build  # noqa: E402


class Parsing(unittest.TestCase):
    def test_values(self):
        self.assertEqual(build.parse_value("17.39"), ("time", 17390))
        self.assertEqual(build.parse_value("1:22.55"), ("time", 82550))
        self.assertEqual(build.parse_value("18:29.59"), ("time", 1109590))
        self.assertEqual(build.parse_value("23.642"), ("time", 23642))
        self.assertEqual(build.parse_value("-1:10.29"), ("time", -70290))
        self.assertEqual(build.parse_value("607"), ("score", 607))
        self.assertEqual(build.parse_value("1,171"), ("score", 1171))
        for bad in ("", "-", "???", "abc", "17,39", "1,17"):
            self.assertIsNone(build.parse_value(bad))

    def test_dates_and_authors(self):
        self.assertEqual(build.parse_date("29-Nov-26"), "2026-11-29")
        self.assertEqual(build.parse_date("26-Jan-07"), "2007-01-26")
        self.assertEqual(build.parse_date("29-Nov-2026"), "2026-11-29")
        self.assertIsNone(build.parse_date("-"))
        self.assertEqual(build.split_authors("Alex  + Bice + "), ["Alex", "Bice"])

    def test_links(self):
        self.assertEqual(build.col(0), "A")
        self.assertEqual(build.col(26), "AA")
        self.assertEqual(build.clean_url("https://www.google.com/url?q=https://x.org/a&sa=D"), "https://x.org/a")
        self.assertIsNone(build.clean_url("not a url"))
        self.assertEqual(build.tmx_ref("https://tmnforever.tm-exchange.com/trackshow/2245"), ("tmnf", 2245))
        self.assertIsNone(build.tmx_ref("https://tm.mania-exchange.com/maps/5474/canyon-a01"))

    def test_sections(self):
        rows = [
            [],
            ["", "Nadeo Map", "", "TAS Record", "vs. RTA", "Author(s)", "Date", "Links", "", "", "", "", "RTA Record", "Player", "Date"],
            ["", "", "A01", "17.39", "-6.38", "a + b", "29-Nov-26", "", "", "", "", "", "23.77", "Axell", "16-Sep-25"],
            ["", "", "A02", "", "", "", "", "", "", "", "", "", "15.26", "Link", "27-Apr-24"],
            [],
            ["", "Pro Tracks:", "", "Some note"],
            [],
            ["", "One Lap", "", "TAS Record", "vs. RTA", "Author(s)", "Date", "Links", "", "", "", "", "RTA Record", "Player", "Date"],
            ["", "", "B01", "9.00", "", "c", "1-Jan-25", "", "", "", "", "", "-", "-", "-"],
            [],
            ["", "Noteworthy alternate TAS runs:"],
            ["", "Nadeo Map", "", "TAS Record", "vs. RTA", "Author(s)", "Date"],
            ["", "", "A01 (No cut)", "18.00", "", "d", "2-Jan-25"],
        ]
        recs, groups = build.parse_game("x", rows, {"C3": "https://tmnf.exchange/trackshow/1", "H3": "https://youtu.be/abc"})
        self.assertEqual([r["name"] for r in recs], ["A01", "A02", "B01", "A01 (No cut)"])
        a01 = recs[0]
        self.assertEqual((a01["group"], a01["cat"], a01["tas"]["v"], a01["tas"]["by"], a01["rta"]["by"]), ("Campaign", "Standard", 17390, ["a", "b"], "Axell"))
        self.assertEqual(a01["tas"]["links"], {"video": "https://youtu.be/abc"})
        self.assertEqual(a01["tmx"], "https://tmnf.exchange/trackshow/1")
        self.assertIsNone(recs[1]["tas"])
        self.assertEqual((recs[2]["group"], recs[2]["cat"], recs[2]["rta"]), ("Pro Tracks", "One Lap", None))
        self.assertEqual(groups, {"Pro Tracks": "Some note"})
        self.assertTrue(recs[3]["alt"])

    def test_unreadable_cells_are_reported(self):
        rows = [
            ["", "Nadeo Map", "", "TAS Record", "vs. RTA", "Author(s)", "Date", "Links", "", "", "", "", "RTA Record", "Player", "Date"],
            ["", "", "A01", "17.39", "", "a", "29 Nvo 26", "", "", "", "", "", "23.7x", "b", "-"],
            ["", "", "A02", "17.39", "", "a", "", "", "", "", "", "", "-", "", "-"],
        ]
        recs, _ = build.parse_game("x", rows, {})
        build.attach_ids(recs)
        for r in recs:
            r["saved"] = build.saved(r)
        issues = [(c["id"], c["issue"]) for c in build.data_checks(recs, set())]
        self.assertIn(("x/a01", "TAS date can’t be read: “29 Nvo 26”"), issues)
        self.assertIn(("x/a01", "RTA time can’t be read: “23.7x”"), issues)
        self.assertIn(("x/a02", "No TAS date"), issues)
        self.assertNotIn("unreadable", recs[0])

    def test_players_merge_spelling_only(self):
        recs = [
            {"id": "1", "cat": "Standard", "alt": False, "kind": "time", "game": "g", "tas": {"v": 10, "by": ["Fabi", "Kim"]}, "rta": {"v": 20}},
            {"id": "2", "cat": "Standard", "alt": False, "kind": "time", "game": "g", "tas": {"v": 10, "by": ["fabi "]}, "rta": {"v": 12}},
            {"id": "3", "cat": "One Lap", "alt": False, "kind": "time", "game": "g", "tas": {"v": 1, "by": ["Kim"]}, "rta": None},
        ]
        ps = {p["key"]: p for p in build.build_players(recs)}
        self.assertEqual(set(ps), {"fabi", "kim"})
        self.assertEqual((ps["fabi"]["tases"], ps["fabi"]["contrib"], ps["fabi"]["saved"]), (2, 1.5, 7))
        self.assertEqual(ps["kim"]["tases"], 1)
        every = {p["key"]: p for p in build.build_players(recs, lambda r: True)}
        self.assertEqual(every["kim"]["tases"], 2)


class AgainstTheSheet(unittest.TestCase):
    """The built data must reproduce the figures the sheet's own Main tab shows."""

    @classmethod
    def setUpClass(cls):
        cls.site = build.build()

    @staticmethod
    def sheet_rule(r):
        """What the Main tab counts: standard tracks, plus TMNF No Cut."""
        return build.is_standard(r) or (r["game"] == "tmnf" and r["cat"] == "No Cut")

    def done_total(self, game):
        rs = [r for r in self.site["records"] if r["game"] == game and self.sheet_rule(r)]
        return sum(1 for r in rs if r["tas"]), len(rs)

    def test_completion_matches_main_tab(self):
        main = {r[5].strip(): r[8].strip() for r in build.read_csv("Main") if len(r) > 8 and "/" in r[8]}
        sheet_name = {"tmnf": "TMNF", "eswc": "TMN ESWC", "remakes": "TMN Remakes", "tmuf": "TMUF",
                      "startrack": "StarTrack", "tms": "TMS", "tmo": "TMO", "tm2": "TM2"}
        for game, label in sheet_name.items():
            done, total = (int(x) for x in main[label].split("/"))
            if game == "tmnf":  # Main lists TMNF standard and No Cut on separate lines
                nd, nt = (int(x) for x in main["TMNF No Cut"].split("/"))
                done, total = done + nd, total + nt
            with self.subTest(game=game):
                self.assertEqual(self.done_total(game), (done, total))

    def test_nearly_every_tas_has_authors_and_a_date(self):
        """A few gaps are typos, listed on the Checks page; many mean the sheet's columns moved, which must block the update."""
        tases = [r["tas"] for r in self.site["records"] if r["tas"]]
        for field in ("by", "date"):
            missing = sum(1 for t in tases if not t[field])
            self.assertLessEqual(missing, len(tases) * 0.02, f"{missing} TASes without {field!r}")

    def test_ids_unique(self):
        ids = [r["id"] for r in self.site["records"]]
        self.assertEqual(len(ids), len(set(ids)))
        pids = [p["id"] for p in self.site["players"]]
        self.assertEqual(len(pids), len(set(pids)))

    def test_leaderboard_matches_main_for_unambiguous_players(self):
        main = {r[11].strip(): r for r in build.read_csv("Main") if len(r) > 14 and r[12].strip().isdigit()}
        ps = {p["name"]: p for p in build.build_players(self.site["records"], self.sheet_rule)}
        for name in ("Kimura", "DELETE_CLUB", "Arkes", "MidnightEuphoria"):
            row = main[name]
            with self.subTest(player=name):
                self.assertEqual(ps[name]["tases"], int(row[12]))
                self.assertAlmostEqual(ps[name]["contrib"], float(row[13]), places=2)
                self.assertEqual(build.parse_value(row[14])[1], round(ps[name]["saved"] / 10) * 10)



class Mirror(unittest.TestCase):
    def test_sources(self):
        import mirror
        self.assertEqual(mirror.source("https://drive.google.com/file/d/1nKM-x_y/view?usp=drive_link", "replay"),
                         "https://drive.usercontent.google.com/download?id=1nKM-x_y&export=download&confirm=t")
        self.assertEqual(mirror.source("https://pastebin.com/HXjKc9uS", "inputs"), "https://pastebin.com/raw/HXjKc9uS")
        self.assertEqual(mirror.source("https://pastebin.com/raw/xsqbFbXq", "inputs"), "https://pastebin.com/raw/xsqbFbXq")
        self.assertEqual(mirror.source("https://tmnf.exchange/recordgbx/12847157", "replay"), "https://tmnf.exchange/recordgbx/12847157")
        self.assertIsNone(mirror.source("https://discord.com/channels/1/2/3", "inputs"))

    def test_validation(self):
        import mirror
        self.assertTrue(mirror.looks_valid(b"GBX\x06\x00", "replay"))
        self.assertFalse(mirror.looks_valid(b"<!DOCTYPE html><html>", "replay"))
        self.assertFalse(mirror.looks_valid(b"PK\x03\x04", "replay"))
        self.assertTrue(mirror.looks_valid(b"0 press up\n", "inputs"))
        import io, zipfile
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr("A01.Replay.Gbx", b"GBX\x06\x00")
        self.assertEqual(mirror.unzip_replay(b.getvalue()), b"GBX\x06\x00")
        self.assertEqual(mirror.unzip_replay(b"GBX\x06"), b"GBX\x06")
        self.assertEqual(mirror.local_path("u", "replay")[:14], "files/replays/")


class SheetSync(unittest.TestCase):
    def test_csvs_only_when_sheet_changed(self):
        try:
            import io, tempfile, openpyxl, sync
        except ImportError:
            self.skipTest("needs openpyxl")
        from unittest import mock
        wb = openpyxl.Workbook()
        wb.remove(wb.active)
        for name in sync.CFG["tabs"]:
            wb.create_sheet(name.replace("/", ""))["A1"] = "x"
        calls = []

        def get(url):
            calls.append(url)
            if "csv" in url:
                return b"a,b\n"
            b = io.BytesIO()
            wb.save(b)
            return b.getvalue()

        counts = []
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(sync, "RAW", Path(tmp)), \
                mock.patch.object(sync, "get", get), mock.patch("builtins.print"):
            for change in (None, None, "new"):
                if change:
                    wb["Main"]["A2"] = change
                calls.clear()
                sync.sync_sheet()
                counts.append(len(calls))
        n = len(sync.CFG["tabs"]) + 1
        self.assertEqual(counts, [n, 1, n])  # unchanged sheet: only the xlsx is downloaded


class DataSafety(unittest.TestCase):
    def test_links_keyed_by_row_survive_an_inserted_row(self):
        rows = [["", "Nadeo Map"], ["", "", "A01"], ["", "", "A02"], ["", "", "A01"]]
        links = {"C2": "u1", "D3": "u2", "C4": "u3", "C9": "far"}
        keyed = build.links_by_row(rows, links)
        self.assertEqual(keyed, {"A01#1!C": "u1", "A02#1!D": "u2", "A01#2!C": "u3", "C9": "far"})
        self.assertEqual(build.links_by_cell(rows, keyed), links)
        inserted = rows[:1] + [["", "", "A00"]] + rows[1:]
        self.assertEqual(build.links_by_row(inserted, {"C3": "u1", "D4": "u2", "C5": "u3"}), {k: v for k, v in keyed.items() if k != "C9"})

    def test_overrides(self):
        recs = [{"id": "x/a", "alt": False, "tas": {"by": ["Kim"]}}, {"id": "x/b", "alt": True, "tas": {"by": ["kimura"]}}]
        o = {"samePlayer": [["Kimura", "Kim"]], "alt": {"x/b": False}, "hide": ["x/a"]}
        try:
            left = build.apply_overrides(recs, o)
            self.assertEqual([(r["id"], r["alt"]) for r in left], [("x/b", False)])
            self.assertEqual(build.player_key(" KIM "), "kimura")
            with self.assertRaises(SystemExit):
                build.apply_overrides(recs, o | {"hide": ["x/gone"]})
        finally:
            build.SAME_PLAYER.clear()

    def test_shrink_guard(self):
        old = [{"game": "a", "tas": {"v": 1}}] * 8 + [{"game": "b", "tas": {"v": 1}}] * 12
        self.assertEqual(build.shrink_problems(old, old), [])
        self.assertEqual(len(build.shrink_problems(old, old[:-1])), 0)  # one map gone: fine
        self.assertEqual(build.shrink_problems(old, old[:8] + old[8:14]), ["TASes would drop from 20 to 14", "b would drop from 12 to 6 maps"])

    def test_logged_history_never_shrinks(self):
        """data/raw/history.json can't be rebuilt from the sources, so no run may drop an entry from it."""
        import subprocess
        try:
            before = subprocess.run(["git", "show", "HEAD:data/raw/history.json"], cwd=ROOT, capture_output=True, check=True).stdout
        except (OSError, subprocess.CalledProcessError):
            self.skipTest("no committed history.json to compare with")
        now = {json.dumps(h, sort_keys=True) for h in json.loads((ROOT / "data/raw/history.json").read_text())}
        lost = [h for h in json.loads(before) if json.dumps(h, sort_keys=True) not in now]
        self.assertEqual(lost, [])


class History(unittest.TestCase):
    def test_beaten_runs_are_logged_once_and_attached(self):
        import tempfile
        from unittest import mock
        old = [{"id": "x/a1", "kind": "time", "tas": {"v": 20000, "by": ["A"], "date": "2026-01-01", "links": {"replay": "u", "replayFile": "f"}}}]
        new = [{"id": "x/a1", "kind": "time", "cat": "Standard",
                "tas": {"v": 19000, "by": ["B"], "date": "2026-02-01", "links": {}}}]
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(build, "HISTORY", Path(tmp) / "h.json"):
            self.assertEqual(build.log_beaten(old, new, "2026-02-02"), 1)
            self.assertEqual(build.log_beaten(old, new, "2026-02-03"), 0)  # same run is not logged twice
            self.assertEqual(build.log_beaten(new, new, "2026-02-03"), 0)  # unchanged: nothing
            build.attach_logged_history(new)
        self.assertTrue(new[0]["logged"])
        self.assertEqual([h["v"] for h in new[0]["history"]], [19000, 20000])
        self.assertEqual(new[0]["history"][1]["links"], {"replay": "u"})

    def test_a_run_whose_faster_successor_was_withdrawn_is_not_beaten(self):
        import tempfile
        from unittest import mock
        run = {"v": 20000, "by": ["A"], "date": "2026-01-01", "links": {}}
        rec = {"id": "x/a1", "kind": "time", "cat": "Standard", "tas": dict(run)}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(build, "HISTORY", Path(tmp) / "h.json"):
            build.HISTORY.write_text(json.dumps([run | {"id": "x/a1", "cat": "Standard", "beatenOn": "2026-02-02"}]))
            build.attach_logged_history([rec])
        self.assertNotIn("history", rec)


class Split(unittest.TestCase):
    def test_split_loses_nothing(self):
        site = build.build()
        full = build.compact(site)
        core, details = build.split(site)
        for r, f in zip(core["records"], full["records"]):
            d = details.get(r["game"], {}).get(r["id"], {})
            for k in ("tas", "rta"):
                if f.get(k):
                    self.assertEqual(r[k]["links"] | d.get(k, {}), f[k]["links"], r["id"])
            for i, h in enumerate(f.get("history", [])):
                self.assertEqual(r["history"][i]["links"] | d["history"][i], h["links"])
            if f.get("tmtas"):
                self.assertEqual(d["tmtas"], f["tmtas"])
            for k in ("cats", "tmx"):
                self.assertEqual(d.get(k), f.get(k), (r["id"], k))


if __name__ == "__main__":
    unittest.main()


class Covers(unittest.TestCase):
    def test_og_image_and_image_check(self):
        import covers
        self.assertEqual(covers.og_image(b'<meta property="og:image" content="https://tmnf.exchange/trackshow/1/image/1" />'),
                         "https://tmnf.exchange/trackshow/1/image/1")
        self.assertIsNone(covers.og_image(b"<html></html>"))
        self.assertTrue(covers.is_image(b"\xff\xd8\xff\xe0rest"))
        self.assertFalse(covers.is_image(b"<!doctype html>"))

    def test_env_icon(self):
        import covers
        html = b'<a><img src="/images/e1.svg" title="Snow"></a><img title="Stadium" class="x" src="/images/e7.svg">'
        self.assertEqual(covers.env_icon(html, "Stadium"), "/images/e7.svg")
        self.assertIsNone(covers.env_icon(html, "Canyon"))
