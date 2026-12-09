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

---

# Addendum: Infrastructure as Code section (2026-12-06)

**Request:** a second top-level section, Infrastructure as Code, with a Terraform primer for coworkers who work in AWS.

- `iac/index.html` is the section page, built the same way as `authentication/index.html`. It has a breadcrumb, an intro and three numbered topic cards. The home page gets a second card, "Infrastructure as Code" with "3 topics →", placed after Authentication. The README lists the section.
- Each explainer follows the Authentication pages: the same head, tokens and both dark-mode blocks, a `← Infrastructure as Code` back link, a Back / Next step walkthrough, a hands-on lab with a failure demo, "Try this", "Three things to remember", the `.next` strip (Terraform basics → State → Variables, outputs and modules) and a Learn prompt that lists exactly what the page teaches. Everything runs client-side with no network calls.
  - `terraform-basics.html` covers why IaC beats console clicks, the HCL blocks (terraform/required_providers, provider, resource, data, references), and init → plan → apply → plan again → destroy. It explains how to read a plan (`+`, `~`, `-/+`, `-`, the summary line and `(known after apply)`). In the lab you edit a config (bucket name, tag, versioning block, instance_type, AMI) and a simulated `terraform plan` updates as you type, using Terraform 1.x layout. Apply and destroy act on a simulated account in dependency order. The failure demo is BucketNotEmpty during a bucket replacement, which leaves a partial apply.
  - `terraform-state.html` covers what is in the state file and addresses, and how plan uses state (refresh and compare). It explains the S3 backend with `use_lockfile` (1.10 experimental, GA in 1.11, when `dynamodb_table` was deprecated), secrets in state, and import blocks or `terraform import`. Lab 1 has two engineers applying at once. Without locking, the last write wins: a role is orphaned, the next plan wants to recreate it and destroy a teammate's role, and an import fixes it. With locking, the second run gets "Error acquiring the state lock". Lab 2 covers console drift ("Objects have changed outside of Terraform"), a deleted bucket, and deleting the state file, which can be fixed by restoring the previous version or importing.
  - `terraform-modules.html` covers variables (types, defaults, validation, tfvars and their precedence), locals, outputs, module sources and version pinning, and three ways to handle environments: module blocks, one root per environment, and workspaces with their caveats. In the lab, one module serves dev and prod with different inputs, in either layout. It shows the resource addresses, the plan counts and `terraform output`. Validation errors stop one plan or both depending on the layout, and the lab warns when two environments would create the same bucket name.
- **Verification:** `python3 -I scripts/check_site.py .` and `node scripts/browser_test.mjs` pass, and the browser test now discovers the new section on its own. A separate CDP script, kept out of the repo, drives every lab scenario and checks the simulated output: `-/+` and "# forces replacement" for the AMI and bucket name, BucketNotEmpty, the lock error, last-write-wins, drift and lost state, and module validation and counts. All 62 checks pass. Screenshots at 1000px light and dark and at 375px were reviewed. They led to these fixes: a duplicate element id that left the lab lists empty, the plan output moved to full width, and the module code no longer cut off.

**Review fixes (code review on PR #3):**
- In the drift lab, an apply with an empty plan now saves the refreshed state, so accepting a console change by putting it in code clears the drift. An empty plan is no longer styled as an error.
- The no-locking import transcript no longer prints lock messages.
- A failed destroy says "Destroy stopped".
- `init` shows `~> 6.0` resolving to the newest 6.x instead of 6.0.0.
- The registry module example pins `terraform-aws-modules/s3-bucket/aws` `~> 5.0`, the major built for AWS provider v6.
- Unused renderer code was removed from the modules page, and the plan is computed once per render.
- The lab test is now in the repo as `scripts/iac_lab_test.mjs`, with a portable harness in `scripts/lab_cdp.mjs`. It has 68 checks: the original 62, plus 6 regressions that fail on the pre-fix pages.

---

# Addendum: per-section reading order on the home page (2026-12-08)

The single 10-step learning path under the cards looked like it belonged to one section and left Infrastructure as Code out. It's replaced by a "Reading order" block: one numbered list per section, laid out in the same grid as the section cards, so each list sits under its card on desktop and stacks on phones. The Entra ID → AWS list is marked "After Authentication", and the intro says to read Authentication, then Entra ID → AWS, to understand the sign-in.

---

# Addendum: EC2/ECS examples and the hands-on lab (2026-12-09)

**Request:** focus the Terraform examples on EC2 servers and ECS, then build a free lab covering everything: free AWS (and free Entra if possible), Terraform run from GitHub Actions deploying to AWS, a simple website on EC2 with a database, and easy teardown and rebuild.

- **Pages:** Basics now builds an EC2 instance, an ECS cluster and an ECS service; the partial-apply failure is `ClusterContainsTasksException` (tasks started by hand). State: drift on an EC2 instance (tag) and its security group (SSH opened), a team race over ECS services, import of an instance. Modules: an ECS-on-EC2 module (cluster, container instances, optional CPU alarm) and the `ec2-instance` registry module. Prompts and lab tests follow.
- **Lab page** `iac/aws-lab.html`: architecture diagram that lights up per stage, cost table, 8 stages with copyable commands and checklists (ticks in localStorage, guarded), troubleshooting.
- **Lab code** `lab/aws-terraform/`: `bootstrap/` (CloudShell, local state: S3 state bucket, GitHub OIDC provider, `lab-github-deploy` role limited to `lab-*` IAM, $5 budget), `infra/` (network without NAT, RDS PostgreSQL db.t4g.micro with password in SSM, EC2 Python site, ECS on EC2 with nginx, Entra SAML provider and read-only role; stages switched by bools), workflows `deploy.yml` (PR plan, merge apply, manual rebuild) and `destroy.yml` (typed confirmation, optional nightly schedule).
- **Verification:** `check_site.py`, `iac_lab_test.mjs` (80 checks) and `browser_test.mjs` pass apart from the Google Fonts requests this sandbox can't make. Terraform isn't available in the sandbox, so `lab-validate.yml` runs `terraform fmt -check`, `init -backend=false` and `validate` on both roots in CI, plus actionlint on the workflows. The app was smoke-tested locally against a stub database. Not tested: a real apply in an AWS account.
