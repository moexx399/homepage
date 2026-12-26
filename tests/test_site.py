"""Catches mistakes in site/ before they are published."""
import re
import struct
import unittest
from html.parser import HTMLParser
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
PAGES = ["index.html", "404.html"]


class Tags(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.tags = []
        self.feed((SITE / page).read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


class Site(unittest.TestCase):
    def test_everything_the_pages_load_is_a_local_file(self):
        for page in PAGES:
            loaded = [a.get("src") or a.get("href") for tag, a in Tags(page).tags
                      if "src" in a or (tag == "link" and a["rel"] != "canonical")]
            self.assertTrue(loaded)
            for address in loaded:
                with self.subTest(page=page, address=address):
                    self.assertTrue(address.startswith("/") and not address.startswith("//"))
                    self.assertTrue((SITE / address[1:]).is_file())
        for file in [*SITE.glob("css/*.css"), *SITE.glob("js/*.js")]:
            text = file.read_text(encoding="utf-8")
            with self.subTest(file=file.name):
                self.assertNotRegex(text, r"https?://|@import|innerHTML|\beval\(")
                for address in re.findall(r"url\((/[^)]+)\)|'(/images/[^']+)'", text):
                    self.assertTrue((SITE / "".join(address)[1:]).is_file(), address)

    def test_content_security_policy(self):
        for page in PAGES:
            with self.subTest(page):
                tags = Tags(page).tags
                policy = [a["content"] for tag, a in tags if a.get("http-equiv") == "Content-Security-Policy"]
                self.assertEqual(len(policy), 1)
                self.assertIn("default-src 'none'", policy[0])
                self.assertNotIn("unsafe", policy[0])
                for tag, attrs in tags:  # the policy would block these
                    self.assertFalse(tag == "style" or "style" in attrs or any(a.startswith("on") for a in attrs), (tag, attrs))
                    self.assertFalse(tag == "script" and "src" not in attrs)

    def test_every_project_has_a_description_a_colour_and_a_scene(self):
        page = (SITE / "index.html").read_text(encoding="utf-8")
        css = (SITE / "css/site.css").read_text(encoding="utf-8")
        scenes = (SITE / "js/scenes.js").read_text(encoding="utf-8").rpartition("return {")[2]
        projects = re.findall(r'data-project="([^"]+)"', page)
        self.assertTrue(projects)
        for project in projects:
            with self.subTest(project):
                self.assertEqual(page.count(f'data-about="{project}"'), 1)
                self.assertRegex(css, rf'\[data-project="{re.escape(project)}"\]\{{--c:#[0-9a-f]{{6}}\}}')
                self.assertRegex(scenes, rf"(?m)^    '?{re.escape(project)}'?: \{{")

    def test_preview_image(self):
        header = (SITE / "images/preview.png").read_bytes()[:24]
        self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", header[16:]), (1200, 630))


if __name__ == "__main__":
    unittest.main()
