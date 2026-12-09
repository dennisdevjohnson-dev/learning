# learning

Interactive explainers on what I'm learning, grouped by topic.

**Live site:** https://dennisdevjohnson-dev.github.io/learning/

## Sections

- [Authentication](authentication/): Basic, Digest, Sessions and Cookies, Bearer tokens and JWT, OAuth 2.0 and OpenID Connect, SAML 2.0
- [Entra ID → AWS](entra-aws/): AWS STS and IAM roles, SigV4, IAM policy evaluation, Entra ID to AWS end to end
- [Infrastructure as Code](iac/): Terraform basics, state, and variables, outputs and modules, with EC2 and ECS examples, plus a hands-on lab

`lab/aws-terraform/` holds the lab's code: Terraform for a bootstrap and the main stack, and the GitHub Actions workflows that deploy it. Learners copy that folder into a repo of their own. `.github/workflows/lab-validate.yml` checks its formatting and validity on every change.

Under the cards, the home page has a **reading order** for each section: a numbered list of its topics. To understand how an Entra ID sign-in becomes an allowed AWS API call, read Authentication first, then Entra ID → AWS.

## Layout

```
index.html              home page: one card per section
assets/site.css         shared styles for the home and section pages
assets/learn-prompt.*   adds "– Learn prompt" beside each explainer's title, and its copy dialog
<section>/index.html    section page: one card per topic
<section>/<topic>.html  an explainer: its own inline CSS/JS, plus the shared Learn prompt assets
scripts/                check_site.py (links + explainer conventions), browser_test.mjs
```

Plain static HTML with no build step. GitHub Pages serves `main` from the repo root.

## Adding content

**A new topic in an existing section**
1. Add `<section>/<topic>.html`. Put a back link to `./` at the top of its `<header>`.
2. Add its Learn prompt:
   - In `<head>`: `<link rel="stylesheet" href="../assets/learn-prompt.css">`
   - Before `</body>`: a `<script type="text/plain" id="learn-prompt">` block holding the page's prompt (what it covers, point by point), then `<script src="../assets/learn-prompt.js"></script>`. Copy the pattern from any `authentication/*.html`.
   - The script adds the "– Learn prompt" link beside the `<h1>` and appends the shared "How to teach me" instructions, so don't repeat them.
3. Add a card for it to `<section>/index.html`, update the topic count on the home page card, and add it to that section's reading-order list on the home page.

**A new section**
1. Copy `authentication/index.html` to `<new-section>/index.html` and replace its cards.
2. Add a card for the section to the root `index.html`, and a reading-order list for it under the cards (same order as the cards).

## Checks

```sh
python3 -I scripts/check_site.py .    # links resolve; every explainer has back link + Learn prompt
node scripts/browser_test.mjs         # headless Chrome/Edge: navigation, controls, Learn prompt
BASE=https://dennisdevjohnson-dev.github.io/learning/ node scripts/browser_test.mjs   # same, against the live site
node scripts/iac_lab_test.mjs         # Terraform labs: plan/apply, locking, drift, modules scenarios
python3 -m http.server -d . 8000      # preview at http://localhost:8000/
```
