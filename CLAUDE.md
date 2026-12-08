# learning

A static site of learning explainers, served by GitHub Pages from `main` at the repo root. There's no build step or dependencies.

## Commands
- Lint: `python3 -I scripts/check_site.py .` (links + explainer conventions). This must exit 0 before you commit.
- Test: `node scripts/browser_test.mjs` (headless Chrome/Edge). This must pass before you merge. Add `BASE=<live url>` to test the deployed site.
- Lab tests: `node scripts/iac_lab_test.mjs` drives the Terraform labs' scenarios (shared harness `scripts/lab_cdp.mjs`). Run it when you change an `iac/` page.
- Preview: `python3 -m http.server -d . 8000`

## Conventions
- Structure: the home page `index.html` has a card per section, `<section>/index.html` has a card per topic, and each topic is a `<section>/<topic>.html` explainer.
- Keep all links relative so the site works under the `/learning/` Pages path.
- The home and section pages use `assets/site.css`. Explainers keep their own inline CSS and JS for their content, share the same design tokens and IBM Plex fonts, and load only the shared `assets/learn-prompt.css` and `.js`.
- Every explainer has a `← <Section>` back link at the top of its `<header>`.
- Every explainer has a Learn prompt. `assets/learn-prompt.js` adds the `– Learn prompt` link beside the `<h1>` and appends the shared teaching instructions. The page's `<script type="text/plain" id="learn-prompt">` holds only the topic-specific points. Those must cover exactly what that page teaches, so update them whenever the page content changes.
- When you add or remove a topic, update the topic count on its home page card and its section's reading-order list on the home page (one `.path` list per section, in the same order as the cards). Auth and Entra ID → AWS topics also appear in each explainer's `.next` strip and in the series line of each Learn prompt; keep the order the same everywhere.
- Use fake values only: AWS accounts 111122223333 / 444455556666, tenant GUID 00000000-0000-0000-0000-000000000000, alice@example.com, AWS documentation example keys.
- The repo is public. Only general concepts go here, with nothing employer-specific.
