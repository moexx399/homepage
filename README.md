# homepage

Source of [brandon-moe.com](https://brandon-moe.com), published with GitHub Pages.

A single page that lists my open source projects next to a scene drawn in terminal characters. It is plain HTML, CSS and JavaScript: no framework, no bundler, no analytics, and nothing loaded from other sites.

| Path | What it is |
| --- | --- |
| `site/` | Everything that gets published, and nothing else |
| `site/index.html` | All the text, links and numbers. The page works without JavaScript |
| `site/js/scenes.js` | One scene per project |
| `site/js/main.js` | Selection, keys, the `:` command line, and printing scenes as characters |
| `scripts/update_numbers.py` | Refreshes the numbers when the site is published |

## Run it locally

```sh
python3 -m http.server -d site 8000
```

Then open <http://localhost:8000>. Opening the file directly doesn't work, because its addresses start at the root of the site.

Run the tests with `python3 -m unittest discover -s tests`. They need nothing but Python.

## Add a project

1. In `site/index.html`, copy a row in `#list` and an `<article>` in `#desc`. Give both the same name in `data-project` and `data-about`. The row links to the repository on GitHub.
2. In `site/css/site.css`, add its colour next to the others.
3. In `site/js/scenes.js`, add a scene under the same name. Every project needs one. A scene paints a small greyscale picture, and the page turns its brightness into characters. The comment at the top of the file explains the coordinates.

The repository must be public and have a release named like `v1.2.3`. Check that the left side still fits without a scrollbar at 1280x680. The tests fail if a description, colour or scene is missing.

To add a contribution, copy an `<li>` in `#panel` and link the pull request.

## How the numbers update

The `pages` workflow runs on every push to `main`, once a day, and by hand from the Actions tab. Before publishing, `scripts/update_numbers.py` asks the GitHub API for each project's commit count and latest release, and for the state of each contribution's pull request. It writes them into the copy that gets published, never into this repository.

- Projects are sorted by commits, most first.
- Merged pull requests come first. One that was closed without merging is left out.
- Only whole numbers and versions like `v1.2.3` are accepted. If the API fails or returns something else, the page keeps the values committed in `site/index.html`, and the run shows a warning.

To refresh the committed values:

```sh
GITHUB_TOKEN=$(gh auth token) python3 scripts/update_numbers.py site/index.html
```

**GitHub turns off scheduled workflows in public repositories after 60 days without repository activity.** The site stays up, but the numbers stop updating. To start again, enable the `pages` workflow in the Actions tab.

## Link preview

`site/images/preview.png` is a 1200x630 screenshot of the page, shown when someone shares the link. It isn't updated automatically, so take a new one after a visible change.

## Credits

The font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the [SIL Open Font License](site/fonts/OFL.txt).
