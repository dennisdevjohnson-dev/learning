#!/usr/bin/env python3
"""Fail if any relative href/src in the site's HTML points at a missing file.

Usage: python3 -I scripts/check_links.py [site_root]
"""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class LinkCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("href", "src") and value:
                self.links.append(value)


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
    pages = sorted(p for p in root.rglob("*.html") if ".git" not in p.parts)
    broken = []
    for page in pages:
        collector = LinkCollector()
        collector.feed(page.read_text(encoding="utf-8"))
        for link in collector.links:
            target = target_for(page, link, root)
            if target is not None and not target.is_file():
                broken.append(f"{page.relative_to(root)}: {link}")
    for line in broken:
        print(f"BROKEN {line}")
    print(f"checked {len(pages)} pages, {len(broken)} broken links")
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
