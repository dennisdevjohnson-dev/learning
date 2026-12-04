# learning

Interactive explainers on what I'm learning, grouped by topic.

**Live site:** https://dennisdevjohnson-dev.github.io/learning/

## Sections

- [Authentication](authentication/): Basic, Digest, Sessions and Cookies

## Layout

```
index.html              home page: one card per section
assets/site.css         shared styles for the home and section pages
<section>/index.html    section page: one card per topic
<section>/<topic>.html  a self-contained explainer (its own inline CSS/JS)
```

Plain static HTML with no build step. GitHub Pages serves `main` from the repo root.

## Adding content

**A new topic in an existing section**
1. Add `<section>/<topic>.html`. Put a back link to `./` at the top of its `<header>`.
2. Add a card for it to `<section>/index.html`, and update the topic count on the home page card.

**A new section**
1. Copy `authentication/index.html` to `<new-section>/index.html` and replace its cards.
2. Add a card for the section to the root `index.html`.

## Checks

```sh
python3 -I scripts/check_links.py .   # every relative link resolves to a file
python3 -m http.server -d . 8000      # preview at http://localhost:8000/
```
