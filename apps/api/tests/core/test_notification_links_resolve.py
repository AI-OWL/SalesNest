"""Every in-app link the API hands to the UI (notification action_url, ops alert href) must be a real page.

Producers kept emitting /practice-desk/*, /leads, and /dashboard/* links after those pages were
removed or moved, and clicking those notifications landed on a 404.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

API_APP = Path(__file__).resolve().parents[2] / "app"
FRONTEND_APP = Path(__file__).resolve().parents[4] / "frontend" / "src" / "app"

_PY_LINK = re.compile(r"""\b(?:action_url|href|source_href)\s*[=:]\s*f?["'](/[^"']*)["']""")
_DICT_LINK = re.compile(r"""["'](?:action_url|href|source_href)["']\s*:\s*f?["'](/[^"']*)["']""")
_SQL_LINK = re.compile(r"""'(/(?:ops|dashboard)/[^']*)'""")


def _page_patterns() -> list[re.Pattern[str]]:
    patterns = []
    for page in FRONTEND_APP.rglob("page.tsx"):
        parts = [p for p in page.parent.relative_to(FRONTEND_APP).parts if not p.startswith("(")]
        segments: list[str] = []
        for part in parts:
            # Next catch-alls (`[...slug]`) serve one or more extra path segments.
            if part.startswith("[...") and part.endswith("]"):
                segments.append(".+")
                break
            if part.startswith("[[...") and part.endswith("]]"):
                segments.append(".*")
                break
            segments.append("[^/]+" if part.startswith("[") else re.escape(part))
        patterns.append(re.compile("^/" + "/".join(segments) + "$" if segments else "^/$"))
    return patterns


def _emitted_links() -> list[tuple[str, str]]:
    found = []
    for path in API_APP.rglob("*.py"):
        text = path.read_text(encoding="utf-8")
        for regex in (_PY_LINK, _DICT_LINK, _SQL_LINK):
            for match in regex.finditer(text):
                link = match.group(1)
                if link.startswith(("/api/", "/logos/", "/v1/")):
                    continue
                found.append((f"{path.relative_to(API_APP)}", link))
    return found


def _route_path(link: str) -> str:
    path = re.split(r"[?#]", link, maxsplit=1)[0].rstrip("/") or "/"
    return re.sub(r"\{[^}]*\}", "x", path)


@pytest.mark.skipif(not FRONTEND_APP.is_dir(), reason="frontend checkout not present")
def test_api_links_point_at_existing_pages():
    pages = _page_patterns()
    links = _emitted_links()
    assert links, "link scan found nothing; the regexes are stale"

    broken = sorted(
        {
            f"{source}: {link}"
            for source, link in links
            if not any(p.match(_route_path(link)) for p in pages)
        }
    )
    assert not broken, "API emits links to pages the frontend does not serve:\n" + "\n".join(broken)
