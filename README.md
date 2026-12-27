# homepage

Source of [brandon-moe.com](https://brandon-moe.com), published with GitHub Pages.

A single page that lists my open source projects next to a scene drawn in terminal characters. It is plain HTML, CSS and JavaScript: no framework, no bundler, no analytics, and nothing loaded from other sites.

| Path | What it is |
| --- | --- |
| `site/` | Everything that gets published, and nothing else |
| `site/index.html` | All the text, links and numbers. The page works without JavaScript |
| `site/js/scenes.js` | One scene per project |
| `site/js/stage.js` | Prints the scenes as characters |
| `site/js/golf.js` | The golf game in the square_impact scene |
| `site/js/flight.js` | How far a shot goes in the game |
| `site/js/demo.js`, `site/css/demo.css` | The infi9 demo, loaded when it is opened |
| `site/js/theme.js` | Picks the color theme before the page is drawn |
| `site/js/main.js` | Selection, views, shareable links, keys and the `:` command line |
| `scripts/update_numbers.py` | Refreshes the numbers and the activity log when the site is published |

## Run it locally

```sh
python3 -m http.server -d site 8000
```

Then open <http://localhost:8000>. Opening the file directly doesn't work, because its addresses start at the root of the site.

Run the tests with `python3 -m unittest discover -s tests` and `node --test tests/flight.test.js tests/demo.test.js`. They need nothing but Python and Node.

## Keys and links

| Key | What it does |
| --- | --- |
| `j` / `k`, arrows | Next or previous project. In a view, the arrows scroll it |
| `enter`, double click | Open the project's details. "View project" goes to GitHub |
| `esc` | Close a view |
| `c` | Copy the install command |
| `:` or `/` | Type a command or a project name |

The commands are `projects`, `details`, `activity`, `contributions`, `about`, `security`, `resume`, `github`, `golf`, `demo`, `theme` and `help`. The first few letters are enough. A whole command wins over the first letters of a project, and those win over the first letters of a command. The Help button lists them all, and each can be clicked. A few more aren't listed.

Everything has an address to share: `#infi9` selects a project, `#infi9/details` opens its details, and `#activity`, `#contributions`, `#about`, `#security`, `#help`, `#golf` and `#infi9/demo` open those. The address follows the screen. Opening or closing a view is a step for the back button, moving between projects is not. An unknown address shows the normal page.

## The golf game

"Play golf" on the square_impact scene, `:golf` or `#golf` starts it. Exit or `esc` goes back to the footage.

- Drag the ball back and let go. The length of the drag is the power, and the ball flies the opposite way, like a slingshot.
- With the keyboard, hold `space` for power and let go to hit. The left and right arrows aim.
- A very short pull doesn't count, and neither does one that is interrupted, for example by turning the phone.
- The best distance lasts until the page is closed. Nothing is saved.

It is only a game. The distances in `site/js/flight.js` are made up to feel right, with 250 to 300 yards at full power, and have nothing to do with launch monitor data. The same pull always gives the same shot, and `tests/flight.test.js` checks that. With reduced motion the ball doesn't fly: the path and the result appear at once.

## The infi9 demo

"Try it" on infi9, `:demo` or `#infi9/demo` opens it. Close, or `esc` at the project list, goes back. It is a hand-written imitation of [infi9](https://github.com/moexx399/infi9), not the real program, and it says so on the screen.

| Key | What it does |
| --- | --- |
| `j` / `k`, arrows, `g` / `G` | Move in the table |
| `enter` | Open a project, an environment or a secret |
| `x` | Reveal or hide the value |
| `d` | Describe the secret |
| `1` to `3` | Switch the environment |
| `/` | Filter with a regular expression. `!` at the start turns it around |
| `esc` | Clear the filter, or go back |

The keys are those of the real program, so change them only when infi9 does. Each has a button too. While the demo is open, the page's own keys are off.

All data is in `site/js/demo.js` and made up. Keep it obviously fake: project names start with `demo-`, values say that they are fake, and hosts end in `example.com`. Nothing is sent or saved, and every value is hidden again when the demo is closed.

## Color themes

`:theme` goes to the next theme, and `:theme paper` picks one: `night` (the default), `amber`, `ocean` or `paper`. The choice is kept in the browser's local storage under `theme`, and nothing is sent anywhere. An unknown value is ignored, and without storage the theme lasts until the page is closed.

To add one, copy a `[data-theme=...]` block in `site/css/site.css`, add its name and background to `site/js/theme.js`, and add a button in `#help`. The tests check that it is complete and that its text has a contrast of at least 4.5:1.

## Add a project

1. In `site/index.html`, copy a row in `#list` and an `<article>` in `#desc`. Give both the same name in `data-project` and `data-about`. The row links to the repository on GitHub.
2. In `site/css/site.css`, add its color next to the others, once for each theme.
3. In `site/js/scenes.js`, add a scene under the same name. Every project needs one. A scene paints a small greyscale picture, and the page turns its brightness into characters. The comment at the top of the file explains the coordinates.
4. In `#details`, copy an `<article>`: `data-detail` is the project's name and `id` is the name plus `/details`. In the `#desc` article, point the Details link to it. Give it three to five points, the install steps, and images or a code example.

The repository must be public and have a release named like `v1.2.3`. Check that the left side still fits without a scrollbar at 1280x680. The tests fail if a description, colour, scene or details are missing.

To add a contribution, copy an `<li>` in `#contributions` and link the pull request.

## Images in the details

They are real output of the real programs, with made-up data. Never show a real server, token, private repository or person. They load only when the details open, so keep `loading="lazy"`, the size and the alt text.

- infi9: the screenshots in its repository's `docs/`.
- ghstat, vaultctx and vaultui: the released programs, run against a fake local server that uses names like `acme` and `example.com`.
- square_impact: `docs/demo.gif` from its repository, which is stretched four times sideways, scaled back to its true shape. Visitors who prefer reduced motion get a still.

## How the numbers update

The `pages` workflow runs on every push to `main`, once a day, and by hand from the Actions tab. Before publishing, `scripts/update_numbers.py` asks the GitHub API for each project's commit count and latest release, and for the state of each contribution's pull request. It writes them into the copy that gets published, never into this repository.

- Projects are sorted by commits, most first.
- Merged pull requests come first. One that was closed without merging is left out.
- The activity log shows the 12 newest releases and merges, at most three releases per project. Drafts and prereleases are left out.
- Only a release's version and the dates come from GitHub. Names, descriptions and links are built from the page itself, never from release notes or titles. A date must be exact and not in the future.
- Only whole numbers and versions like `v1.2.3` are accepted. If the API fails or returns something else, the page keeps the values and entries committed in `site/index.html`, and the run shows a warning.

To refresh the committed values:

```sh
GITHUB_TOKEN=$(gh auth token) python3 scripts/update_numbers.py site/index.html
```

**GitHub turns off scheduled workflows in public repositories after 60 days without repository activity.** The site stays up, but the numbers stop updating. To start again, enable the `pages` workflow in the Actions tab.

## Link preview

`site/images/preview.png` is a 1200x630 screenshot of the page, shown when someone shares the link. It isn't updated automatically, so take a new one after a visible change.

## Credits

The font is [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the [SIL Open Font License](site/fonts/OFL.txt).
