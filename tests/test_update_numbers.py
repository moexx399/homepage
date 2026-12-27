"""Runs scripts/update_numbers.py on the real page against a fake GitHub API."""
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = (ROOT / "site/index.html").read_text(encoding="utf-8")
ROWS = re.findall(r'data-project="([^"]+)"', PAGE)
PULL = r'<li>\s*<a href="[^"]+/pull/(\d+)"'
PULLS = re.findall(PULL, PAGE)


def release(version, when, draft=False, prerelease=False):
    return {"tagName": version, "publishedAt": when, "isDraft": draft, "isPrerelease": prerelease}


def repo(commits, version, releases=None):
    return {
        "releases": {"nodes": [release(version, "2026-01-05T10:00:00Z")] if releases is None else releases},
        "latestRelease": {"tagName": version},
        "defaultBranchRef": {"target": {"history": {"totalCount": commits}}},
    }


def answer(repos=None, states=None):
    """A good reply, with the given entries replaced (by position on the page)."""
    data = {f"r{i}": repo(500 - i, f"v9.{i}.0") for i in range(len(ROWS))}
    data |= {f"p{i}": {"pullRequest": {"state": "MERGED", "mergedAt": f"2025-0{i + 1}-01T00:00:00Z"}} for i in range(len(PULLS))}
    data |= {f"r{i}": value for i, value in (repos or {}).items()}
    data |= {f"p{i}": {"pullRequest": {"state": s}} for i, s in (states or {}).items()}
    return json.dumps({"data": data}).encode()


def run(body=b"", status=200, api=None, token="test", page=PAGE):
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(status)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, args=(.01,), daemon=True).start()
    try:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "index.html")
            path.write_text(page, encoding="utf-8")
            done = subprocess.run(
                [sys.executable, ROOT / "scripts/update_numbers.py", path,
                 "--api", api or f"http://127.0.0.1:{server.server_port}/"],
                env={**os.environ, "GITHUB_TOKEN": token}, capture_output=True, text=True, timeout=60,
            )
            return done, path.read_text(encoding="utf-8")
    finally:
        server.shutdown()
        server.server_close()


def log(page):
    """The activity log as (date, name, link, text)."""
    block = re.search(r'<ol class="log">(.*?)</ol>', page, re.S)[1]
    return re.findall(r'<time datetime="([^"]+)">.*?<strong>([^<]+)</strong>\s*<a href="https://github.com/([^"]+)">([^<]+)</a>', block, re.S)


def commits(page):
    return dict(zip(re.findall(r'data-project="([^"]+)"', page),
                    map(int, re.findall(r"data-commits>(\d+)<", page))))


class Fallback(unittest.TestCase):
    """The committed page must come through untouched, with exit code 0."""

    def assert_unchanged(self, **reply):
        done, page = run(**reply)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("::warning::", done.stdout)
        self.assertEqual(page, PAGE)

    def test_unreachable(self):
        self.assert_unchanged(api="http://127.0.0.1:1/")

    def test_no_token(self):
        self.assert_unchanged(token="")

    def test_error_status(self):
        for status in 401, 403, 500, 502:
            with self.subTest(status):
                self.assert_unchanged(status=status, body=b'{"message": "no"}')

    def test_garbage(self):
        for body in (b"", b"<html>oops</html>", b"\xff\xfe\x00", b"null", b"[]", b"3", b"{}", b"[" * 200_000,
                     b'{"data": null, "errors": [{}]}', b'{"data": []}', b'{"data": {"r0": 7, "p0": "x"}}'):
            with self.subTest(body[:20]):
                self.assert_unchanged(body=body)

    def test_bad_values(self):
        bad_commits = [None, True, 0, -5, 1.5, "116", 10**9, [], {}, "<script>"]
        bad_versions = [None, 1, "", "1.2.3", "v1.2", "v1.2.3-rc1", "v1.2.3\n", "v1.2.3<script>", "v٣.1.1", r"\g<1>", ["v1.2.3"]]
        everything_bad = {i: "<script>alert(1)</script>" for i in range(len(PULLS))}
        for count, version in zip(bad_commits + [None], bad_versions, strict=True):
            with self.subTest(commits=count, version=version):
                self.assert_unchanged(body=answer(
                    {i: repo(count, version) for i in range(len(ROWS))}, everything_bad))


class Update(unittest.TestCase):
    def test_writes_numbers_and_sorts(self):
        last = len(ROWS) - 1
        done, page = run(answer({last: repo(1234, "v10.20.30")}))
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertNotIn("::warning::", done.stdout)
        order = [ROWS[last], *ROWS[:last]]
        self.assertEqual(list(commits(page)), order)
        self.assertEqual(re.findall(r'data-about="([^"]+)"', page), order)
        self.assertEqual(commits(page)[ROWS[last]], 1234)
        self.assertIn("data-version>v10.20.30<", page)

    def test_one_bad_value_does_not_spoil_the_rest(self):
        _, page = run(answer({0: repo("x", "v7.7.7"), 1: None}))
        self.assertEqual(commits(page)[ROWS[0]], commits(PAGE)[ROWS[0]])
        self.assertIn("data-version>v7.7.7<", page)
        self.assertEqual(commits(page)[ROWS[1]], commits(PAGE)[ROWS[1]])
        self.assertEqual(commits(page)[ROWS[2]], 498)

    def test_contributions(self):
        _, page = run(answer(states={0: "OPEN", 1: "CLOSED"}))
        self.assertEqual(re.findall(PULL, page), [*PULLS[2:], PULLS[0]])
        self.assertEqual(re.findall(r'class="(\w+)" data-state>([^<]+)<', page),
                         [("ok", "merged")] * (len(PULLS) - 2) + [("wait", "open PR")])

    def test_a_second_run_changes_nothing(self):
        _, once = run(answer())
        _, twice = run(answer(), page=once)
        self.assertEqual(once, twice)

    def test_broken_page_is_an_error(self):
        first = log(PAGE)[0][0]
        for page in "", PAGE.replace('class="log"', 'class="x"'), PAGE.replace(first, "2999-01-01T00:00:00Z"), PAGE.replace(first, "today"), \
                PAGE.replace("<time", "<b", 1), PAGE.replace("data-commits", "data-x", 1), PAGE.replace(f'data-about="{ROWS[0]}"', 'data-about="x"'):
            done, after = run(answer(), page=page)
            self.assertNotEqual(done.returncode, 0)
            self.assertEqual(after, page)


class Activity(unittest.TestCase):
    """The log only ever holds valid dates and versions, and links to our own repositories."""

    def entries(self, releases, **more):
        """The log entries of the first project, when the API lists these releases for it."""
        done, page = run(answer({0: repo(500, "v9.0.0", releases)}, **more))
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertNotIn("<script", page.partition('<ol class="log">')[2].partition("</ol>")[0])
        return [(when, link.rpartition("/")[2]) for when, _, link, _ in log(page) if f"/{ROWS[0]}/releases/" in link]

    def test_newest_first_with_limits(self):
        many = [release(f"v1.{n}.0", f"2026-02-{n:02}T00:00:00Z") for n in (3, 9, 1, 7, 5)]
        done, page = run(answer({i: repo(500 - i, "v1.0.0", many) for i in range(len(ROWS))}))
        self.assertNotIn("::warning::", done.stdout)
        entries = log(page)
        self.assertEqual(len(entries), 12)
        self.assertEqual([e[0] for e in entries], sorted((e[0] for e in entries), reverse=True))
        for project in ROWS:
            versions = [link.rpartition("/")[2] for _, _, link, _ in entries if link.startswith(f"moexx399/{project}/")]
            self.assertEqual(versions, ["v1.9.0", "v1.7.0", "v1.5.0"][:len(versions)])

    def test_words_and_links(self):
        _, page = run(answer(states={2: "OPEN", 3: "CLOSED"}))
        entries = log(page)
        self.assertEqual(len(entries), len(ROWS) + 2)
        self.assertIn(("2026-01-05T10:00:00Z", "infi9", f"moexx399/infi9/releases/tag/v9.{ROWS.index('infi9')}.0", f"Released v9.{ROWS.index('infi9')}.0"), entries)
        self.assertEqual(entries[-2:], [
            ("2025-02-01T00:00:00Z", "Croft", "vitali87/croft/pull/2952", "Merged: Option to start with the terminal panel hidden"),
            ("2025-01-01T00:00:00Z", "Hatchet", "hatchet-dev/hatchet-charts/pull/26", "Merged: Helm chart image repository and tag overrides"),
        ])

    def test_drafts_and_prereleases_are_left_out(self):
        good = release("v1.0.0", "2026-01-01T00:00:00Z")
        for other in (release("v2.0.0", "2026-02-01T00:00:00Z", draft=True), release("v2.0.0", None, draft=True),
                      release("v2.0.0", "2026-02-01T00:00:00Z", prerelease=True), release("v2.0.0", "2026-02-01T00:00:00Z", draft=None),
                      {"tagName": "v2.0.0", "publishedAt": "2026-02-01T00:00:00Z"}):
            with self.subTest(other):
                self.assertEqual(self.entries([other, good]), [("2026-01-01T00:00:00Z", "v1.0.0")])

    def test_bad_entries_are_left_out(self):
        good = release("v1.0.0", "2026-01-01T00:00:00Z")
        dates = ["2999-01-01T00:00:00Z", "2026-02-30T00:00:00Z", "2026-01-01", "2026-01-01T00:00:00Z\n", "2026-01-01T00:00:00+00:00", "0000-00-00T00:00:00Z",
                 "٢٠٢٦-01-01T00:00:00Z", '"><script>alert(1)</script>', "yesterday", "", 0, None, True, [], {}]
        versions = ["1.0.1", "v2", "v2.0.0-rc1", "v2.0.0/../../../evil", 'v2.0.0"><script>', "v2.0.0\n", r"\g<1>", "javascript:alert(1)", None, 2, ["v2.0.0"], {}]
        bad = [release("v2.0.0", d) for d in dates] + [release(v, "2026-02-01T00:00:00Z") for v in versions] + [None, 7, "x", [], {}]
        for other in bad:
            with self.subTest(other):
                self.assertEqual(self.entries([other, good]), [("2026-01-01T00:00:00Z", "v1.0.0")])

    def test_only_garbage_keeps_the_committed_entries(self):
        before = [(when, link.rpartition("/")[2]) for when, _, link, _ in log(PAGE) if f"/{ROWS[0]}/releases/" in link]
        self.assertTrue(before)
        for releases in "x", {"a": 1}, [], [release("v2.0.0", "2999-01-01T00:00:00Z")]:
            with self.subTest(releases):
                self.assertEqual(self.entries(releases), before)

    def test_bad_merge_dates(self):
        for when in "2999-01-01T00:00:00Z", "<script>", None, 5:
            with self.subTest(when):
                body = json.loads(answer())
                body["data"]["p0"]["pullRequest"]["mergedAt"] = when
                done, page = run(json.dumps(body).encode())
                self.assertIn("::warning::", done.stdout)
                self.assertFalse([e for e in log(page) if e[2].endswith(f"/pull/{PULLS[0]}")])
                self.assertEqual(len(log(page)), len(ROWS) + len(PULLS) - 1)


if __name__ == "__main__":
    unittest.main()
