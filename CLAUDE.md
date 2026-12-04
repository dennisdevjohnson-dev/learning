# learning

A static site of learning explainers, served by GitHub Pages from `main` at the repo root. There's no build step or dependencies.

## Commands
- Test/lint: `python3 -I scripts/check_links.py .`. This must exit 0 before you commit.
- Preview: `python3 -m http.server -d . 8000`

## Conventions
- Structure: the home page `index.html` has a card per section, `<section>/index.html` has a card per topic, and each topic is a self-contained `<section>/<topic>.html`.
- Keep all links relative so the site works under the `/learning/` Pages path.
- The home and section pages use `assets/site.css`. Explainers keep their own inline CSS but share the same design tokens and IBM Plex fonts.
- Every explainer has a `← <Section>` back link at the top of its `<header>`.
- Every explainer has a `– Learn prompt` link beside its `<h1>` (`assets/learn-prompt.css` and `.js`). The prompt in its `<template id="learn-prompt">` must cover exactly what that page teaches, so update it whenever the page content changes.
- When you add or remove a topic, update the topic count on its home page card.
- The repo is public. Only general concepts go here, with nothing employer-specific.
