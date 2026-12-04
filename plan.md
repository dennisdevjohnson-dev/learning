# Plan: learning site with a home page and topic sections

## Context
The user wants a public site for sharing what they learn in their new position. The home page shows one clickable **card** per learning section. (The "rectangle thing" is a card; a modal is a pop-up dialog, which isn't needed here.) Clicking a card opens that section's page, which lists its subtopics. The first section is **Authentication**, built from the three explainers already in the repo (`basic-auth.html`, `digest-auth.html`, `sessions.html`, from commit fd47faf). Hosting is **GitHub Pages** on the existing public repo `dennisdevjohnson-dev/learning`. Pages isn't enabled yet (the API returns 404).

## Structure
```
index.html                  home: hero + grid of section cards
assets/site.css             shared styles for the home and section pages
authentication/
  index.html                section page: cards for each subtopic, in reading order
  basic-auth.html           moved (git mv) from the repo root
  digest-auth.html          moved
  sessions.html             moved
scripts/check_links.py      stdlib-only checker: every relative href/src resolves to a file
.nojekyll                   serve the files as-is
README.md                   what this is, live URL, how to add a section or topic
CLAUDE.md                   check command, conventions
plan.md                     this plan (committed, per the working agreement)
```

## Design
- **Look:** reuse the explainers' design tokens so the whole site feels like one system: the `:root` variables in `basic-auth.html` (`--paper`, `--panel`, `--ink`, `--muted`, `--line`, `--display`/`--body`/`--mono`), the IBM Plex fonts, `prefers-color-scheme` dark mode and the `.panel` look (white panel, 1px line, 10px radius). These go into `assets/site.css`. The explainers keep their own inline CSS and aren't restyled.
- **Home page cards:** each card is a single `<a>`, so the whole rectangle is clickable. It shows the section title, a one-line summary and a topic count ("3 topics"). It gets hover and focus states. The grid is responsive (`repeat(auto-fill, minmax(260px, 1fr))`). There's only the Authentication card for now.
- **Section page:** a breadcrumb (`Home / Authentication`), a short intro, then numbered subtopic cards in reading order: 1 Basic, 2 Digest, 3 Sessions & Cookies. Each card gets a one-line summary taken from that page's `.lede`.
- **Explainers:** the only change is a small back link (`← Authentication`) at the top of each page's existing `<header>`. It uses inline styling that matches their tokens.
- **No build step and no JS framework:** plain static HTML, so adding a topic means copying a file and adding one card.

## Adding content later (documented in the README)
- New topic: drop `authentication/<topic>.html` in and add a card to `authentication/index.html`.
- New section: create `<section>/index.html` by copying the Authentication section page, then add a card to the root `index.html`.

## Git and deploy
1. Branch `site-index` off `main`. Commit the plan and the changes, ending the message with the Co-Authored-By line.
2. Push and open a PR on GitHub with `gh pr create`. Following the working agreement, this goes through a PR rather than straight to `main`.
3. After the user merges, enable Pages to serve from `main` at `/` with `gh api -X POST repos/dennisdevjohnson-dev/learning/pages -f 'source[branch]=main' -f 'source[path]=/'`. The site will be at **https://dennisdevjohnson-dev.github.io/learning/**.

## Verification
- `python3 -I scripts/check_links.py .` exits 0. I'll also confirm it fails on a deliberately broken link before relying on it.
- `python3 -m http.server -d . 8000`, then fetch `/`, `/authentication/` and each explainer with `curl` and confirm each returns 200. Then open the pages in a browser and click from Home to Authentication to an explainer and back.
- Check dark mode and a narrow (mobile) width.
- After Pages is enabled, `curl -I` the live URL and the `/authentication/` URL.

---

# Addendum: Learn prompt on each explainer (2026-12-04)

**Request:** next to each explainer's title, show "Title – Learn prompt". Clicking it opens the prompt for that page with a Copy button, ready to paste into an AI chat to discuss exactly what the page covers.

- `assets/learn-prompt.css` and `assets/learn-prompt.js` are shared by all explainers and use their existing tokens (`--panel`, `--ink`, `--safe`).
- Each explainer's `<h1>` is wrapped in `.lp-title` with a dash and a `Learn prompt` button. The dash and button are held together (nowrap) so they wrap as one on phones.
- The prompt text lives in each page's `<template id="learn-prompt">`. It lists the page's specific points, then asks the AI to tutor one point at a time, check understanding, and end with a 5-question quiz.
- The dialog is a native modal `<dialog>`. It closes with ×, Esc or a backdrop click. Copy uses the Clipboard API, falls back to select + `execCommand`, and shows a "Copied" status.
- **Verification:** the link checker, plus a headless-browser test (CDP) confirming that the link sits on the title line, the dialog opens as a modal with the page's prompt, Copy puts the exact text on the clipboard, × and the backdrop close it, and there are no JS errors. It's also checked in light, dark and phone widths. The new checks were confirmed failing against the live site before the change.
