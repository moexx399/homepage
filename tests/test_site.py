"""Catches mistakes in site/ before they are published."""
import re
import struct
import unittest
from html.parser import HTMLParser
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
PAGES = ["index.html", "404.html"]
POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'"


def themes():
    """{theme: {name: color}}, with each project's color under the project's name."""
    css = (SITE / "css/site.css").read_text(encoding="utf-8")
    default = dict(re.findall(r"--([a-z]+):([^;}]+)", re.search(r"(?m)^:root\{(.*)\}$", css)[1]))
    default |= dict(re.findall(r'(?m)^\[data-project="([^"]+)"\]\{--c:([^}]+)\}', css))
    found = {"night": default}
    for name, values in re.findall(r"(?m)^\[data-theme=(\w+)\]\{(.*)\}$", css):
        found[name] = dict(re.findall(r"--([a-z]+):([^;}]+)", values))
        found[name] |= dict(re.findall(rf'(?m)^\[data-theme={name}\] \[data-project="([^"]+)"\]\{{--c:([^}}]+)\}}', css))
    return found


def contrast(one, two):
    def luminance(color):
        parts = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        r, g, b = (p / 12.92 if p <= .04045 else ((p + .055) / 1.055) ** 2.4 for p in parts)
        return .2126 * r + .7152 * g + .0722 * b
    low, high = sorted((luminance(one), luminance(two)))
    return (high + .05) / (low + .05)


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
            loaded = [a.get("src") or a.get("srcset") or a.get("href") for tag, a in Tags(page).tags
                      if "src" in a or "srcset" in a or (tag == "link" and a["rel"] != "canonical")]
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
                self.assertEqual(policy[0], POLICY if page == "index.html" else POLICY.replace(" script-src 'self';", ""))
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

    def test_every_theme_is_complete_and_readable(self):
        page = (SITE / "index.html").read_text(encoding="utf-8")
        projects = re.findall(r'data-project="([^"]+)"', page)
        script = (SITE / "js/theme.js").read_text(encoding="utf-8")
        found = themes()
        self.assertEqual(re.findall(r"\['(\w+)', '(#[0-9a-f]{6})'\]", script), [(name, t["bg"]) for name, t in found.items()])
        self.assertEqual(re.findall(r'data-run="theme (\w+)"', page), list(found))
        for name, theme in found.items():
            self.assertEqual(theme.keys(), found["night"].keys())
            for key, color in theme.items():
                with self.subTest(theme=name, color=key):
                    self.assertRegex(color, r"^#[0-9a-f]{6}$")
            for text in "ink", "soft", "dim", "ok", "wait", "a", *projects:
                for back in "bg", "panel", "hover":
                    with self.subTest(theme=name, text=text, on=back):
                        self.assertGreaterEqual(contrast(theme[text], theme[back]), 4.5)
            for back in "a", "bright", *projects:
                with self.subTest(theme=name, text="on", on=back):
                    self.assertGreaterEqual(contrast(theme["on"], theme[back]), 4.5)

    def test_the_theme_is_set_before_the_page_is_drawn(self):
        tags = Tags("index.html").tags
        addresses = [a.get("src") or a.get("href") for _, a in tags]
        self.assertLess(addresses.index("/js/theme.js"), addresses.index("/css/site.css"))
        self.assertIn(("script", {"src": "/js/theme.js"}), tags)

    def test_help_lists_every_command(self):
        page = (SITE / "index.html").read_text(encoding="utf-8")
        script = (SITE / "js/main.js").read_text(encoding="utf-8")
        listed = re.findall(r'data-run="(\w+)">:\1<', page)
        commands = re.findall(r"(?m)^    \['(\w+)'", re.search(r"const commands = new Map\((.*?)\n  \]\);", script, re.S)[1])
        self.assertTrue(commands)
        self.assertEqual(sorted(listed), sorted(commands))
        for name in re.findall(r"(?m)^    \['(\w+)'", re.search(r"const hidden = new Map\((.*?)\n  \]\);", script, re.S)[1]):
            self.assertNotIn(f'data-run="{name}"', page)

    def test_every_project_has_details(self):
        page = (SITE / "index.html").read_text(encoding="utf-8")
        for project in re.findall(r'data-project="([^"]+)"', page):
            with self.subTest(project):
                self.assertEqual(page.count(f'href="#{project}/details"'), 1)
                blocks = re.findall(rf'<article data-detail="{re.escape(project)}" id="{re.escape(project)}/details">(.*?)</article>', page, re.S)
                self.assertEqual(len(blocks), 1)
                block = blocks[0]
                self.assertIn(f'href="https://github.com/moexx399/{project}"', block)
                self.assertIn('<h2 tabindex="-1">', block)
                self.assertTrue(3 <= block.count("<li>") <= 5)
                self.assertTrue("<img" in block or 'class="example"' in block)
                self.assertIn("<pre><code>", block)
                self.assertEqual(block.count('class="cmd link"'), 1)
                self.assertEqual(block.count('class="cmd install"'), 1)

    def test_the_demo_is_only_loaded_when_it_is_opened(self):
        tags = Tags("index.html").tags
        demo = [a for _, a in tags if "data-script" in a]
        self.assertEqual(len(demo), 1)
        for address in demo[0]["data-script"], demo[0]["data-style"]:
            self.assertTrue((SITE / address[1:]).is_file())
            self.assertRegex(address, r"^/(css|js)/[^\"?]+$")  # the workflow adds the commit to these
            self.assertNotIn(address, [a.get("src") or a.get("href") for _, a in tags])
        script = (SITE / "js/demo.js").read_text(encoding="utf-8")
        self.assertNotRegex(script, r"fetch\(|XMLHttpRequest|WebSocket|sendBeacon|[lL]ocalStorage|sessionStorage|document\.cookie|insertAdjacentHTML|outerHTML")

    def test_images_wait_until_they_are_shown(self):
        images = [a for tag, a in Tags("index.html").tags if tag == "img"]
        self.assertTrue(images)
        for image in images:
            with self.subTest(image["src"]):
                self.assertEqual(image.get("loading"), "lazy")
                self.assertTrue(image.get("alt") and image.get("width") and image.get("height"))

    def test_links_inside_the_page_lead_somewhere(self):
        tags = Tags("index.html").tags
        ids = [a["id"] for _, a in tags if "id" in a]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertLessEqual({"about", "security", "activity", "contributions"}, set(ids))
        for tag, attrs in tags:
            if tag == "a" and attrs["href"].startswith("#"):
                self.assertIn(attrs["href"][1:], ids)

    def test_preview_image(self):
        header = (SITE / "images/preview.png").read_bytes()[:24]
        self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", header[16:]), (1200, 630))


if __name__ == "__main__":
    unittest.main()
