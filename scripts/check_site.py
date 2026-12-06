#!/usr/bin/env python3
"""Site checks: every relative href/src resolves to a file, and every explainer
(<section>/<topic>.html) has its back link and a Learn prompt.

Usage: python3 -I scripts/check_site.py [site_root]
"""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class LinkCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.back_link = False
        self.prompt_text = None
        self._in_header = False
        self._in_prompt = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for name in ("href", "src"):
            if attrs.get(name):
                self.links.append(attrs[name])
        if tag == "header":
            self._in_header = True
        if tag == "a" and self._in_header and attrs.get("href") == "./":
            self.back_link = True
        if tag == "script" and attrs.get("id") == "learn-prompt" and attrs.get("type") == "text/plain":
            self._in_prompt = True
            self.prompt_text = ""

    def handle_endtag(self, tag):
        if tag == "header":
            self._in_header = False
        if tag == "script":
            self._in_prompt = False

    def handle_data(self, data):
        if self._in_prompt:
            self.prompt_text += data


def explainer_problems(collector):
    """What an explainer page is missing, per the conventions in CLAUDE.md."""
    missing = []
    if not collector.back_link:
        missing.append('no back link (<a href="./">) in <header>')
    if "../assets/learn-prompt.css" not in collector.links:
        missing.append("missing ../assets/learn-prompt.css")
    if "../assets/learn-prompt.js" not in collector.links:
        missing.append("missing ../assets/learn-prompt.js")
    if collector.prompt_text is None:
        missing.append('no <script type="text/plain" id="learn-prompt">')
    elif len(collector.prompt_text.strip()) < 200:
        missing.append("learn-prompt text is empty or too short")
    return missing


def target_for(page: Path, link: str, root: Path):
    """Return the file a relative link resolves to, or None if it isn't local."""
    parts = urlsplit(link)
    if parts.scheme or parts.netloc or not parts.path:
        return None  # external URL, mailto:, or same-page #anchor
    path = unquote(parts.path)
    base = root if path.startswith("/") else page.parent
    target = (base / path.lstrip("/")).resolve()
    if path.endswith("/") or target.is_dir():
        target = target / "index.html"
    return target


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    pages = sorted(p for p in root.rglob("*.html")
                   if not any(part.startswith(".") for part in p.relative_to(root).parts))
    broken, incomplete, explainers = [], [], 0
    for page in pages:
        collector = LinkCollector()
        collector.feed(page.read_text(encoding="utf-8"))
        for link in collector.links:
            target = target_for(page, link, root)
            if target is not None and not target.is_file():
                broken.append(f"{page.relative_to(root)}: {link}")
        rel = page.relative_to(root)
        if len(rel.parts) == 2 and rel.name != "index.html":
            explainers += 1
            incomplete += [f"{rel}: {m}" for m in explainer_problems(collector)]
    for line in broken:
        print(f"BROKEN {line}")
    for line in incomplete:
        print(f"INCOMPLETE {line}")
    print(f"checked {len(pages)} pages ({explainers} explainers): "
          f"{len(broken)} broken links, {len(incomplete)} explainer problems")
    return 1 if broken or incomplete else 0


if __name__ == "__main__":
    sys.exit(main())
