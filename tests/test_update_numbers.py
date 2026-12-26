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
PULLS = re.findall(r"/pull/(\d+)", PAGE)


def repo(commits, version):
    return {
        "latestRelease": {"tagName": version},
        "defaultBranchRef": {"target": {"history": {"totalCount": commits}}},
    }


def answer(repos=None, states=None):
    """A good reply, with the given entries replaced (by position on the page)."""
    data = {f"r{i}": repo(500 - i, f"v9.{i}.0") for i in range(len(ROWS))}
    data |= {f"p{i}": {"pullRequest": {"state": "MERGED"}} for i in range(len(PULLS))}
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
    threading.Thread(target=server.serve_forever, daemon=True).start()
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
        self.assertEqual(re.findall(r"/pull/(\d+)", page), [*PULLS[2:], PULLS[0]])
        self.assertEqual(re.findall(r'class="(\w+)" data-state>([^<]+)<', page),
                         [("ok", "merged")] * (len(PULLS) - 2) + [("wait", "open PR")])

    def test_a_second_run_changes_nothing(self):
        _, once = run(answer())
        _, twice = run(answer(), page=once)
        self.assertEqual(once, twice)

    def test_broken_page_is_an_error(self):
        for page in "", PAGE.replace("data-commits", "data-x", 1), PAGE.replace(f'data-about="{ROWS[0]}"', 'data-about="x"'):
            done, after = run(answer(), page=page)
            self.assertNotEqual(done.returncode, 0)
            self.assertEqual(after, page)


if __name__ == "__main__":
    unittest.main()
