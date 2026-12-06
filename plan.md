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
- `learn-prompt.js` wraps the page's `header h1` in `.lp-title` and adds a dash plus a `Learn prompt` button. The dash and button are held together (nowrap) so they wrap as one on phones. Pages don't hand-copy this markup.
- Each page's prompt lives in `<script type="text/plain" id="learn-prompt">`, so the text is kept verbatim (e.g. `<encoded>` isn't parsed as markup). It holds only the page-specific points and the series line. The JS appends the shared "How to teach me" block: one point at a time, check understanding, end with a 5-question quiz.
- The dialog is a native modal `<dialog>` with an inner `.lp-box`. It closes with ×, Esc, or a backdrop click, but only when both mouse press and release land outside the box, so clicks in its padding and text-selection drags don't close it. Copy uses the Clipboard API, falls back to select + `execCommand`, and shows a "Copied" status.
- `scripts/check_links.py` became `scripts/check_site.py`. It also fails if an explainer lacks its back link, the Learn prompt assets, or prompt text.
- The browser test is committed as `scripts/browser_test.mjs`. It serves the repo itself or takes `BASE=<url>`, finds the sections and topics from the cards, and checks navigation, every control, and the Learn prompt: placement, modal, exact clipboard copy, resize, padding/gap/drag clicks staying open, and backdrop/×/Esc closing.
- **Verification:** both scripts pass. The Learn prompt checks were confirmed failing against the live site before the change. The code review's dialog-closing and resize bugs were reproduced by the browser test (12 failures) before being fixed. Screenshots were checked in light, dark and phone widths.

---

# Addendum: full authentication series and Entra ID → AWS section (2026-12-06)

**Goal:** coworkers who come to help should understand exactly how an Entra ID sign-in becomes access to AWS resources. In this environment, the user signs in at My Apps, clicks the AWS tile, a SAML assertion is posted to `signin.aws.amazon.com/saml`, they pick an account and role, STS issues temporary credentials, every call is SigV4-signed, and IAM policies decide. This is Entra ID federated directly to an IAM SAML identity provider, not IAM Identity Center.

**Learning path (10 pages):** Basic → Digest → Sessions + cookies → Bearer tokens / JWT → OAuth + OIDC → SAML → STS + roles → SigV4 → IAM policy → Entra ID → AWS end to end.

- `authentication/` gains `jwt.html`, `oauth-oidc.html` and `saml.html`. The section page has cards 1–6.
- New section `entra-aws/` has `sts-roles.html`, `sigv4.html`, `iam-policy.html` and the capstone `entra-to-aws.html`. Its `index.html` follows the Authentication section-page pattern.
- On the home page: an Entra ID → AWS card, the Authentication card updated to 6 topics, and a numbered learning path across both sections (`.path` styles in `assets/site.css`).
- Every explainer's `.next` strip and Learn prompt series line list the full path.
- Each new page was built by its own agent against a common brief (match the existing explainers' structure and tokens, real crypto via WebCrypto where the topic has it, fake values only, Learn prompt matching the page). Then they were integrated and reviewed here.
- Accuracy anchors:
  - SigV4 reproduces AWS's published ListUsers example signature (`5d672d79…b5d7`).
  - PKCE reproduces the RFC 7636 test vector.
  - JWT HS256, SAML digests and SigV4 variants were cross-checked against Node `crypto`.
  - The IAM evaluator passes 29 cases.
  - The AADSTS50105, SAML federation and AccessDenied wordings were checked against Microsoft and AWS docs.
- `check_site.py` now skips dot-directories (local agent worktrees under `.claude/`). `browser_test.mjs` launches the browser with extensions disabled (policy-installed extensions hung headless runs), and its prompt-topic check handles short titles like "SAML 2.0".
- **Verification:** `check_site.py` reports 0 broken links and 0 explainer problems across 13 pages. `browser_test.mjs` passes 158/158 across 10 explainers. Each page also has its own lab test (31–42 checks). Screenshots were checked at 1000px light/dark and 375px.
