#!/usr/bin/env python3
"""Refresh the numbers in index.html from the GitHub API.

Usage: GITHUB_TOKEN=... python3 scripts/update_numbers.py path/to/index.html

Updates each project's commit count and latest release, and the state of each
pull request under Contributions. Sorts the projects by commits, lists merged
pull requests first and drops those that were closed without merging.

The page says what to look up: the project links and the pull request links.
Everything the API returns is untrusted. A value is written only if it passes
the checks below, otherwise the page keeps the one it has. An API failure is a
warning, never an error, so the site still gets published.
"""
import argparse
import http.client
import json
import os
import re
import sys
import urllib.request

API = "https://api.github.com/graphql"
MAX_COMMITS = 999_999
MAX_REPLY = 1_000_000
VERSION = re.compile(r"v[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}")
STATES = {"MERGED": ("ok", "merged"), "OPEN": ("wait", "open PR")}

ROW = re.compile(r'<a class="row item" data-project="([\w.-]+)" href="https://github\.com/([\w.-]+)/([\w.-]+)">.*?</a>', re.S)
ABOUT = re.compile(r'<article data-about="([\w.-]+)">.*?</article>', re.S)
PULL = re.compile(r'[ \t]*<li>\s*<a href="https://github\.com/([\w.-]+)/([\w.-]+)/pull/([0-9]+)">.*?</li>\n', re.S)
COMMITS = re.compile(r"(<span data-commits>)([0-9]+)(</span>)")
RELEASE = re.compile(r"(<span data-version>)([^<]*)(</span>)")
STATE = re.compile(r'<span class="(ok|wait)" data-state>[^<]*</span>')


def warn(message):
    # Only our own words and names from the page go in here, never API data.
    print(f"::warning::{message}")


def fetch(api, token, repos, pulls):
    """Ask for everything in one GraphQL request. Returns {} if that fails."""
    parts = []
    for i, (owner, name) in enumerate(repos):
        parts.append(
            f"r{i}: repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{"
            " latestRelease { tagName }"
            " defaultBranchRef { target { ... on Commit { history { totalCount } } } } }"
        )
    for i, (owner, name, number) in enumerate(pulls):
        parts.append(
            f"p{i}: repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{"
            f" pullRequest(number: {int(number)}) {{ state }} }}"
        )
    request = urllib.request.Request(
        api,
        data=json.dumps({"query": "{" + " ".join(parts) + "}"}).encode(),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "moexx399-homepage",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as reply:
            answer = json.loads(reply.read(MAX_REPLY))
    except (OSError, ValueError, RecursionError, http.client.HTTPException) as error:
        warn(f"GitHub API request failed ({type(error).__name__}); keeping the committed numbers")
        return {}
    return dig(answer, "data") or {}


def dig(value, *keys):
    """Follow keys through nested dicts. None if anything is missing."""
    for key in keys:
        if not isinstance(value, dict):
            return None
        value = value.get(key)
    return value


def valid_commits(value):
    return type(value) is int and 0 < value <= MAX_COMMITS


def valid_version(value):
    return isinstance(value, str) and VERSION.fullmatch(value) is not None


def replace_each(pattern, text, blocks):
    """Put the given blocks, in order, where the pattern matches."""
    remaining = iter(blocks)
    return pattern.sub(lambda _: next(remaining, ""), text)


def update(page, data):
    rows = []
    for i, match in enumerate(ROW.finditer(page)):
        row, project = match[0], match[1]
        commits = dig(data, f"r{i}", "defaultBranchRef", "target", "history", "totalCount")
        version = dig(data, f"r{i}", "latestRelease", "tagName")
        if valid_commits(commits):
            row = COMMITS.sub(rf"\g<1>{commits}\g<3>", row)
        else:
            warn(f"{project}: no valid commit count, keeping the committed one")
        if valid_version(version):
            row = RELEASE.sub(rf"\g<1>{version}\g<3>", row)
        else:
            warn(f"{project}: no valid release version, keeping the committed one")
        rows.append((int(COMMITS.search(row)[2]), project, row))
    rows.sort(key=lambda r: -r[0])  # stable: ties keep the order of the page

    pulls = []
    for i, match in enumerate(PULL.finditer(page)):
        item, name = match[0], f"{match[1]}/{match[2]}#{match[3]}"
        state = dig(data, f"p{i}", "pullRequest", "state")
        if state == "CLOSED":
            print(f"{name}: closed without merging, left out")
            continue
        if isinstance(state, str) and state in STATES:
            css, label = STATES[state]
            item = STATE.sub(f'<span class="{css}" data-state>{label}</span>', item)
        else:
            warn(f"{name}: no valid state, keeping the committed one")
        pulls.append(item)
    pulls.sort(key=lambda item: STATE.search(item)[1] != "ok")

    abouts = {m[1]: m[0] for m in ABOUT.finditer(page)}
    page = replace_each(ROW, page, [row for _, _, row in rows])
    page = replace_each(ABOUT, page, [abouts[project] for _, project, _ in rows])
    return replace_each(PULL, page, pulls)


def check(page):
    """Stop on mistakes in our own page. These must be fixed, not published."""
    projects = [m[1] for m in ROW.finditer(page)]
    if not projects or len(set(projects)) != len(projects):
        sys.exit("error: no projects found, or one is listed twice")
    described = [m[1] for m in ABOUT.finditer(page)]
    if len(projects) != page.count("data-project=") or sorted(projects) != sorted(described):
        sys.exit("error: every project needs one row and one description in the documented form")
    for match in ROW.finditer(page):
        if len(COMMITS.findall(match[0])) != 1 or len(RELEASE.findall(match[0])) != 1:
            sys.exit(f"error: {match[1]} needs one commit count and one version")
    pulls = [m[0] for m in PULL.finditer(page)]
    if len(pulls) != page.count("data-state") or any(len(STATE.findall(p)) != 1 for p in pulls):
        sys.exit("error: every contribution needs a pull request link and one state")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("page")
    parser.add_argument("--api", default=API, help="another GraphQL address, for tests")
    args = parser.parse_args()

    with open(args.page, encoding="utf-8") as file:
        page = file.read()
    check(page)

    token = os.environ.get("GITHUB_TOKEN", "")
    data = {}
    if token:
        data = fetch(
            args.api,
            token,
            [(m[2], m[3]) for m in ROW.finditer(page)],
            [(m[1], m[2], m[3]) for m in PULL.finditer(page)],
        )
    else:
        warn("GITHUB_TOKEN is not set; keeping the committed numbers")

    page = update(page, data)
    with open(args.page, "w", encoding="utf-8") as file:
        file.write(page)
    for match in ROW.finditer(page):
        print(match[1], COMMITS.search(match[0])[2], RELEASE.search(match[0])[2])


if __name__ == "__main__":
    main()
